-- Owner order notifications on the admin app (Web Push; owner approved the web-push library 2026-12-22).
-- NOT APPLIED: waiting for the owner's approval of this migration. Additive only.
-- One row per subscribed owner device. Server-only (no public policy); admins may read/manage.
create table push_subscriptions (
  id text primary key,
  admin_id text not null,                          -- admin email or id that subscribed the device
  endpoint text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh text not null,
  auth text not null,
  user_agent text not null default '',
  created_at timestamptz not null default now(),
  last_success_at timestamptz,
  failures int not null default 0 check (failures >= 0)
);
alter table push_subscriptions enable row level security;
create policy "admin all" on push_subscriptions for all using (is_admin()) with check (is_admin());

-- Unit of work: teach commit_changes the new table (same function, one more table).
create or replace function commit_changes(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  -- Parents before children for upserts; the reverse for deletes.
  upsert_order text[] := array['business_settings','app_counters','encrypted_credentials','categories','products','variants','product_media',
    'contacts','contact_tags','consent_events','suppressions','promotions','orders','order_items','order_media','order_history','quotes',
    'reservations','payments','refunds','invoices','promotion_redemptions','reminder_jobs','webhook_events','conversations','messages',
    'campaigns','campaign_recipients','carts','cart_lines','whatsapp_templates','outbox_messages',
    'recipes','digital_products','digital_purchases','push_subscriptions','audit_events'];
  pks jsonb := '{
    "business_settings":["id"],"app_counters":["key"],"encrypted_credentials":["id"],"categories":["id"],"products":["id"],"variants":["id"],
    "product_media":["id"],"contacts":["id"],"contact_tags":["contact_id","tag"],"consent_events":["id"],"suppressions":["contact_id","channel"],
    "promotions":["id"],"orders":["id"],"order_items":["id"],"order_media":["id"],"order_history":["order_id","seq"],"quotes":["id"],
    "reservations":["id"],"payments":["id"],"refunds":["id"],"invoices":["id"],"promotion_redemptions":["promotion_id","order_id"],
    "reminder_jobs":["id"],"webhook_events":["key"],"conversations":["id"],"messages":["id"],"campaigns":["id"],
    "campaign_recipients":["campaign_id","contact_id"],"carts":["id"],"cart_lines":["id"],"whatsapp_templates":["key","locale"],
    "outbox_messages":["id"],"recipes":["id"],"digital_products":["id"],"digital_purchases":["id"],"push_subscriptions":["id"],"audit_events":["id"]}';
  t text; d text; rows jsonb; keys text; cols text; sets text; r record; cap int; booked int;
begin
  -- Lock the capacity dates first, so the check below sees a stable picture.
  for d in select jsonb_array_elements_text(coalesce(p->'capacity'->'dates', '[]')) order by 1 loop
    perform pg_advisory_xact_lock(hashtext('capacity:' || d));
  end loop;

  -- Optimistic concurrency on orders.
  for r in select * from jsonb_to_recordset(coalesce(p->'expect_orders', '[]')) as x(id text, updated_at timestamptz) loop
    -- The app writes millisecond timestamps; compare at that precision.
    if not exists (select 1 from orders o where o.id = r.id and date_trunc('milliseconds', o.updated_at) = date_trunc('milliseconds', r.updated_at)) then
      raise exception 'conflict' using errcode = '40001';
    end if;
  end loop;

  -- Reminder jobs: claimed by another run since they were read → conflict (never sent twice).
  for r in select * from jsonb_to_recordset(coalesce(p->'expect_jobs', '[]')) as x(id text, attempts int) loop
    if not exists (select 1 from reminder_jobs j where j.id = r.id and j.attempts = r.attempts) then
      raise exception 'conflict' using errcode = '40001';
    end if;
  end loop;

  -- Campaign recipients: status moved since read (another batch handled it) → conflict (never sent twice).
  for r in select * from jsonb_to_recordset(coalesce(p->'expect_recipients', '[]')) as x(campaign_id text, contact_id text, status text) loop
    if not exists (select 1 from campaign_recipients c where c.campaign_id = r.campaign_id and c.contact_id = r.contact_id and c.status = r.status) then
      raise exception 'conflict' using errcode = '40001';
    end if;
  end loop;

  -- Promotion usage as increments within the limit.
  for r in select * from jsonb_to_recordset(coalesce(p->'promo_deltas', '[]')) as x(id text, delta int) loop
    update promotions set usage_count = usage_count + r.delta
      where id = r.id and (usage_limit is null or usage_count + r.delta <= usage_limit);
    if not found then raise exception 'promotion_limit' using errcode = 'P0001'; end if;
  end loop;

  -- Deletes, children first.
  for i in reverse array_length(upsert_order, 1) .. 1 loop
    t := upsert_order[i];
    rows := p->'deletes'->t;
    continue when rows is null or jsonb_array_length(rows) = 0;
    if t = 'invoices' then raise exception 'issued documents are immutable'; end if;
    select string_agg(quote_ident(k), ',') into keys from jsonb_array_elements_text(pks->t) k;
    execute format('delete from %I where (%s) in (select %s from jsonb_populate_recordset(null::%I, $1))', t, keys, keys, t) using rows;
  end loop;

  -- Upserts, parents first, with the columns the server sent.
  foreach t in array upsert_order loop
    rows := p->'upserts'->t;
    continue when rows is null or jsonb_array_length(rows) = 0;
    select string_agg(quote_ident(k), ',') into keys from jsonb_array_elements_text(pks->t) k;
    select string_agg(quote_ident(k), ',') into cols from jsonb_object_keys(rows->0) k;
    select string_agg(format('%1$I = excluded.%1$I', k), ',') into sets
      from jsonb_object_keys(rows->0) k where k not in (select jsonb_array_elements_text(pks->t));
    if t = 'app_counters' then
      sets := 'value = greatest(app_counters.value, excluded.value)';
    end if;
    if t = 'invoices' or sets is null then
      execute format('insert into %I (%s) select %s from jsonb_populate_recordset(null::%I, $1) on conflict (%s) do nothing', t, cols, cols, t, keys) using rows;
    else
      execute format('insert into %I (%s) select %s from jsonb_populate_recordset(null::%I, $1) on conflict (%s) do update set %s', t, cols, cols, t, keys, sets) using rows;
    end if;
  end loop;

  -- Capacity per date after the writes (holds that expired do not count).
  for d in select jsonb_array_elements_text(coalesce(p->'capacity'->'dates', '[]')) loop
    select coalesce((select capacity from capacity_overrides where local_date = d::date), (p->'capacity'->>'daily')::int) into cap;
    select coalesce(sum(units), 0) into booked from reservations
      where local_date = d::date and not released and (expires_at is null or expires_at > now());
    if booked > cap then raise exception 'capacity_full' using errcode = 'P0001'; end if;
  end loop;

  return jsonb_build_object('ok', true);
end $$;

revoke execute on function commit_changes(jsonb) from public, anon, authenticated;
grant execute on function commit_changes(jsonb) to service_role;
