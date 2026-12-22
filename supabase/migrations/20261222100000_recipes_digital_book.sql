-- Recipes & ideas (free, public) and the digital recipe book (owner request 2026-12-22).
-- NOT APPLIED: waiting for the owner's approval. Additive only (new tables, policies, and
-- commit_changes taught the three new tables); no existing row is changed.

-- ------------------------------------------------------------------ recipes
-- One row per language: a French recipe and an English recipe are independent posts
-- (owner: "an english and french version, separate"). translation_of optionally links the two
-- versions for hreflang; each language may have posts the other doesn't.
create table recipes (
  id text primary key,
  locale text not null check (locale in ('en', 'fr')),
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  title text not null check (char_length(title) between 2 and 120),
  summary text not null default '' check (char_length(summary) <= 300),
  cover_path text,                                  -- key in the "catalogue" bucket, served by /media
  cover_alt text not null default '' check (char_length(cover_alt) <= 160),
  prep_minutes int check (prep_minutes between 0 and 1440),
  cook_minutes int check (cook_minutes between 0 and 1440),
  servings text not null default '' check (char_length(servings) <= 60),
  ingredients jsonb not null default '[]' check (jsonb_typeof(ingredients) = 'array'),
  steps jsonb not null default '[]' check (jsonb_typeof(steps) = 'array'),
  tips text not null default '' check (char_length(tips) <= 4000),
  tags text[] not null default '{}',
  video_url text check (video_url is null or video_url ~ '^https://'),
  translation_of text references recipes(id) on delete set null,
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (locale, slug)
);
create index recipes_published_idx on recipes (locale, published_at desc) where status = 'published';
alter table recipes enable row level security;
create policy "public reads published recipes" on recipes for select using (status = 'published');
create policy "admin all" on recipes for all using (is_admin()) with check (is_admin());

-- ------------------------------------------------------------ digital book
-- One book for now, sold at a single price, with a separate PDF per language (buyer picks).
-- Files live in the private bucket; a product without a file for a language cannot be bought
-- in that language. Price and tax come from the app (never hardcoded here).
create table digital_products (
  id text primary key,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null check (char_length(title) between 2 and 120),
  description text not null default '',
  cover_path text,
  price_cents int not null check (price_cents >= 0),
  file_path_en text,                                -- key in the "private" bucket
  file_path_fr text,
  published boolean not null default false,
  fr jsonb,                                         -- French title/description overlay
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table digital_products enable row level security;
create policy "public reads published digital products" on digital_products for select using (published);
create policy "admin all" on digital_products for all using (is_admin()) with check (is_admin());

-- Purchases: paid only when Stripe's signed webhook says so. The download link is an opaque
-- token stored hashed, expiring and limited in count.
create table digital_purchases (
  id text primary key,
  product_id text not null references digital_products(id),
  locale text not null check (locale in ('en', 'fr')),
  email text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  name text not null default '',
  amount_cents int not null check (amount_cents >= 0),
  tax_cents int not null default 0 check (tax_cents >= 0),
  status text not null default 'pending' check (status in ('pending', 'paid', 'refunded', 'failed')),
  stripe_session_id text unique,
  stripe_payment_intent_id text,
  paid_at timestamptz,
  download_token_hash text unique,
  download_expires_at timestamptz,
  download_count int not null default 0 check (download_count >= 0),
  max_downloads int not null default 5 check (max_downloads between 1 and 50),
  created_at timestamptz not null default now()
);
create index digital_purchases_email_idx on digital_purchases (lower(email));
alter table digital_purchases enable row level security;
create policy "admin all" on digital_purchases for all using (is_admin()) with check (is_admin());
-- No public policy: buyers reach their download only through the server (service role).

-- -------------------------------------------- unit of work: the three new tables
create or replace function commit_changes(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  -- Parents before children for upserts; the reverse for deletes.
  upsert_order text[] := array['business_settings','app_counters','encrypted_credentials','categories','products','variants','product_media',
    'contacts','contact_tags','consent_events','suppressions','promotions','orders','order_items','order_media','order_history','quotes',
    'reservations','payments','refunds','invoices','promotion_redemptions','reminder_jobs','webhook_events','conversations','messages',
    'campaigns','campaign_recipients','carts','cart_lines','whatsapp_templates','outbox_messages',
    'recipes','digital_products','digital_purchases','audit_events'];
  pks jsonb := '{
    "business_settings":["id"],"app_counters":["key"],"encrypted_credentials":["id"],"categories":["id"],"products":["id"],"variants":["id"],
    "product_media":["id"],"contacts":["id"],"contact_tags":["contact_id","tag"],"consent_events":["id"],"suppressions":["contact_id","channel"],
    "promotions":["id"],"orders":["id"],"order_items":["id"],"order_media":["id"],"order_history":["order_id","seq"],"quotes":["id"],
    "reservations":["id"],"payments":["id"],"refunds":["id"],"invoices":["id"],"promotion_redemptions":["promotion_id","order_id"],
    "reminder_jobs":["id"],"webhook_events":["key"],"conversations":["id"],"messages":["id"],"campaigns":["id"],
    "campaign_recipients":["campaign_id","contact_id"],"carts":["id"],"cart_lines":["id"],"whatsapp_templates":["key","locale"],
    "outbox_messages":["id"],"recipes":["id"],"digital_products":["id"],"digital_purchases":["id"],"audit_events":["id"]}';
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
