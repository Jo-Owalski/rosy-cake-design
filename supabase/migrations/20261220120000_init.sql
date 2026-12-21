-- Rosy Cake Design — initial schema (mirrors lib/db/types.ts).
-- Money: integer CAD cents. Rates: basis points. Timestamps: UTC. Local dates: America/Edmonton.
-- RLS is enabled on every table and denies by default; only published catalogue rows are public.
-- NOT YET APPLIED to any Supabase project (see TASKS.md).
-- Revised 2026-12-21 before the first apply: ids are text (the app's prefixed ids, e.g. ord_…,
-- with gen_random_uuid()::text as default) instead of uuid; unused buckets removed.

create extension if not exists pgcrypto;
create extension if not exists citext;

create table business_settings (
  id smallint primary key default 1 check (id = 1),
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table integration_settings (
  provider text primary key,            -- stripe | resend | meta | ai
  mode text not null default 'mock' check (mode in ('mock','test','live')),
  config jsonb not null default '{}',   -- non-secret only
  account_identity text,                -- e.g. Stripe account id, WABA phone id
  updated_at timestamptz not null default now()
);

create table encrypted_credentials (
  id text primary key default gen_random_uuid()::text,
  provider text not null,
  name text not null,
  ciphertext text not null,             -- AES-256-GCM, format v{n}.iv.tag.data
  key_version int not null,
  last4 text not null,
  rotated_at timestamptz not null default now(),
  unique (provider, name)
);

create table admin_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner','staff')),
  created_at timestamptz not null default now()
);

create table audit_events (
  id text primary key default gen_random_uuid()::text,
  at timestamptz not null default now(),
  actor text not null,
  action text not null,
  target text not null,
  meta jsonb not null default '{}'
);
create index on audit_events (at desc);

create table products (
  id text primary key default gen_random_uuid()::text,
  slug text not null unique,
  name text not null,
  category text not null check (category in ('cakes','cupcakes','pastries','custom','catering')),
  summary text not null default '',
  description text not null default '',
  pricing text not null check (pricing in ('fixed','quote')),
  flavours text[] not null default '{}',
  allows_inscription boolean not null default false,
  lead_time_days int check (lead_time_days >= 0),
  deposit_bps int check (deposit_bps between 0 and 10000),
  capacity_units int not null default 1 check (capacity_units > 0),
  allergen_note text not null default '',
  published boolean not null default false,
  featured boolean not null default false,
  created_at timestamptz not null default now()
);

create table variants (
  id text primary key default gen_random_uuid()::text,
  product_id text not null references products(id) on delete cascade,
  label text not null,
  servings text not null default '',
  price_cents int not null check (price_cents >= 0),
  position int not null default 0
);

create table product_media (
  id text primary key default gen_random_uuid()::text,
  product_id text not null references products(id) on delete cascade,
  storage_path text not null,
  alt text not null,
  position int not null default 0
);

create table blocked_dates (local_date date primary key, reason text);
create table capacity_overrides (local_date date primary key, capacity int not null check (capacity >= 0));

create table contacts (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  phone_e164 text unique,
  email citext unique,
  created_at timestamptz not null default now(),
  check (phone_e164 is not null or email is not null)
);


create table contact_tags (contact_id text references contacts(id) on delete cascade, tag text not null, primary key (contact_id, tag));

create table consent_events (
  id text primary key default gen_random_uuid()::text,
  contact_id text not null references contacts(id) on delete cascade,
  channel text not null check (channel in ('email','whatsapp')),
  status text not null check (status in ('granted','revoked')),
  source text not null,
  evidence text not null,
  at timestamptz not null default now()
);
create index on consent_events (contact_id, channel, at desc);

create table suppressions (
  contact_id text references contacts(id) on delete cascade,
  channel text not null check (channel in ('email','whatsapp')),
  at timestamptz not null default now(),
  primary key (contact_id, channel)
);

create table promotions (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  code citext unique,
  kind text not null check (kind in ('fixed','percent')),
  value int not null check (value > 0),
  starts_at timestamptz,
  ends_at timestamptz,
  min_spend_cents int not null default 0,
  eligible_product_ids text[] not null default '{}',
  usage_limit int,
  usage_count int not null default 0,
  active boolean not null default true,
  show_on_storefront boolean not null default false
);

create sequence order_number_seq start 1001;

create table orders (
  id text primary key default gen_random_uuid()::text,
  number text not null unique default ('RCD-' || nextval('order_number_seq')),
  source text not null check (source in ('website','whatsapp','manual')),
  kind text not null check (kind in ('standard','custom','catering')),
  contact_id text not null references contacts(id),
  status text not null check (status in ('requested','quoted','awaiting_deposit','confirmed','in_production','ready','fulfilled','cancelled')),
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid','partial','paid','refunded','disputed')),
  currency text not null default 'CAD' check (currency = 'CAD'),
  fulfillment text not null check (fulfillment in ('pickup','delivery')),
  delivery_address text,
  requested_date date not null,
  description text not null default '',
  dietary_notes text not null default '',
  guest_count int,
  totals jsonb,                         -- immutable snapshot once priced
  deposit_due_at timestamptz,
  balance_due_date date,
  promotion_id text references promotions(id),
  tracking_token_hash text not null unique,
  needs_reconciliation boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on orders (status);
create index on orders (requested_date);

create table order_items (
  id text primary key default gen_random_uuid()::text,
  order_id text not null references orders(id) on delete cascade,
  product_id text references products(id),
  variant_id text references variants(id),
  name text not null,
  variant_label text,
  flavour text,
  inscription text,
  unit_price_cents int not null,
  quantity int not null check (quantity between 1 and 50),
  line_total_cents int not null
);

create table order_media (
  id text primary key default gen_random_uuid()::text,
  order_id text not null references orders(id) on delete cascade,
  storage_path text not null,           -- private bucket
  content_type text not null,
  bytes int not null,
  source text not null check (source in ('website','whatsapp','admin'))
);

create table order_history (
  id bigint generated always as identity primary key,
  order_id text not null references orders(id) on delete cascade,
  at timestamptz not null default now(),
  actor text not null,
  event text not null
);

create table quotes (
  id text primary key default gen_random_uuid()::text,
  order_id text not null references orders(id) on delete cascade,
  version int not null,
  lines jsonb not null,
  totals jsonb not null,
  deposit_bps int not null,
  notes text not null default '',
  expires_at timestamptz not null,
  accepted_at timestamptz,
  superseded boolean not null default false,
  created_at timestamptz not null default now(),
  unique (order_id, version)
);

create table reservations (
  id text primary key default gen_random_uuid()::text,
  order_id text not null references orders(id) on delete cascade,
  local_date date not null,
  units int not null check (units > 0),
  expires_at timestamptz,               -- null = firm
  released boolean not null default false
);
create index on reservations (local_date) where not released;

create table payments (
  id text primary key default gen_random_uuid()::text,
  order_id text not null references orders(id),
  amount_cents int not null check (amount_cents > 0),
  method text not null check (method in ('stripe','interac','cash')),
  state text not null check (state in ('pending','succeeded','failed')),
  external_id text unique,
  provider_account text,
  reference text,
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

create table refunds (
  id text primary key default gen_random_uuid()::text,
  order_id text not null references orders(id),
  payment_id text not null references payments(id),
  amount_cents int not null check (amount_cents > 0),
  reason text not null,
  external_id text unique,
  created_at timestamptz not null default now()
);

create table invoice_counters (year int primary key, last int not null default 0);

create table invoices (
  id text primary key default gen_random_uuid()::text,
  number text not null unique,
  order_id text not null references orders(id),
  kind text not null check (kind in ('invoice','receipt')),
  snapshot jsonb not null,              -- immutable
  storage_path text,
  issued_at timestamptz not null default now()
);

create table reminder_jobs (
  id text primary key default gen_random_uuid()::text,
  key text not null unique,             -- order:kind:due:offset:channel
  order_id text not null references orders(id) on delete cascade,
  kind text not null check (kind in ('deposit','balance')),
  channel text not null check (channel in ('email','whatsapp')),
  due_date date not null,
  send_on date not null,
  status text not null default 'pending' check (status in ('pending','claimed','sent','suppressed','failed','dead')),
  attempts int not null default 0,
  lease_until timestamptz,
  last_error text
);
create index on reminder_jobs (status, send_on);

create table webhook_events (
  key text primary key,                 -- provider:event_id
  received_at timestamptz not null default now(),
  payload jsonb
);

create table conversations (
  id text primary key default gen_random_uuid()::text,
  contact_id text not null references contacts(id),
  provider text not null default 'meta',
  mode text not null default 'auto' check (mode in ('auto','human')),
  last_inbound_at timestamptz,
  takeover_reason text
);

create table messages (
  id text primary key default gen_random_uuid()::text,
  conversation_id text not null references conversations(id) on delete cascade,
  direction text not null check (direction in ('in','out')),
  provider_message_id text unique,
  origin text not null check (origin in ('customer','assistant','owner','system','unknown')),
  status text not null,
  body text,
  media_path text,
  created_at timestamptz not null default now()
);

create table campaigns (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  channel text not null check (channel in ('email','whatsapp')),
  body text not null,
  status text not null default 'draft',
  created_at timestamptz not null default now()
);
create table campaign_recipients (
  campaign_id text references campaigns(id) on delete cascade,
  contact_id text references contacts(id),
  status text not null default 'queued',
  provider_message_id text,
  primary key (campaign_id, contact_id)
);
create table promotion_redemptions (
  promotion_id text references promotions(id),
  order_id text references orders(id),
  at timestamptz not null default now(),
  primary key (promotion_id, order_id)
);
create table outbox_jobs (
  id text primary key default gen_random_uuid()::text,
  key text not null unique,
  kind text not null,
  payload jsonb not null,
  status text not null default 'pending',
  attempts int not null default 0,
  lease_until timestamptz,
  run_after timestamptz not null default now()
);
create table site_content (key text primary key, value jsonb not null);

-- ---------------------------------------------------------------- RLS
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

create function is_admin() returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from admin_profiles where user_id = auth.uid()) $$;

create policy "public reads published products" on products for select using (published);
create policy "public reads variants of published products" on variants for select using (exists (select 1 from products p where p.id = product_id and p.published));
create policy "public reads published product media" on product_media for select using (exists (select 1 from products p where p.id = product_id and p.published));

-- Admin read/write on operational tables (encrypted_credentials stays service-role only).
do $$
declare t text;
begin
  foreach t in array array['business_settings','integration_settings','audit_events','products','variants','product_media','blocked_dates','capacity_overrides','contacts','contact_tags','consent_events','suppressions','promotions','orders','order_items','order_media','order_history','quotes','reservations','payments','refunds','invoices','reminder_jobs','conversations','messages','campaigns','campaign_recipients','promotion_redemptions','site_content'] loop
    execute format('create policy "admin all" on %I for all using (is_admin()) with check (is_admin())', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- RPCs (transactional invariants)
-- Atomic capacity hold: serialises on the date with an advisory lock.
create function reserve_capacity(p_order text, p_date date, p_units int, p_hold_minutes int, p_daily_capacity int)
returns text language plpgsql security definer set search_path = public as $$
declare booked int; cap int; rid text;
begin
  perform pg_advisory_xact_lock(hashtext('capacity:' || p_date::text));
  select coalesce((select capacity from capacity_overrides where local_date = p_date), p_daily_capacity) into cap;
  select coalesce(sum(units), 0) into booked from reservations
    where local_date = p_date and not released and (expires_at is null or expires_at > now());
  if booked + p_units > cap then raise exception 'capacity_full' using errcode = 'P0001'; end if;
  insert into reservations (order_id, local_date, units, expires_at)
    values (p_order, p_date, p_units, case when p_hold_minutes is null then null else now() + make_interval(mins => p_hold_minutes) end)
    returning id into rid;
  return rid;
end $$;

-- Unique, gap-free per year invoice numbers.
create function next_invoice_number(p_kind text) returns text language plpgsql security definer set search_path = public as $$
declare y int := extract(year from now() at time zone 'America/Edmonton'); n int;
begin
  insert into invoice_counters (year, last) values (y, 1)
    on conflict (year) do update set last = invoice_counters.last + 1
    returning last into n;
  return (case when p_kind = 'invoice' then 'INV-' else 'RCT-' end) || y || '-' || lpad(n::text, 4, '0');
end $$;

-- Atomic promotion redemption within its usage cap.
create function redeem_promotion(p_promotion text, p_order text) returns boolean language plpgsql security definer set search_path = public as $$
begin
  update promotions set usage_count = usage_count + 1
    where id = p_promotion and active and (usage_limit is null or usage_count < usage_limit);
  if not found then return false; end if;
  insert into promotion_redemptions (promotion_id, order_id) values (p_promotion, p_order);
  return true;
end $$;

-- Lease-based job claim for cron (skip locked rows held by a concurrent run).
create function claim_reminder_jobs(p_today date, p_limit int) returns setof reminder_jobs language sql security definer set search_path = public as $$
  update reminder_jobs j set status = 'claimed', attempts = attempts + 1, lease_until = now() + interval '5 minutes'
  where j.id in (
    select id from reminder_jobs
    where send_on <= p_today and (status in ('pending','failed') or (status = 'claimed' and lease_until < now()))
    order by send_on limit p_limit for update skip locked)
  returning j.*;
$$;

revoke execute on function reserve_capacity, next_invoice_number, redeem_promotion, claim_reminder_jobs from public, anon, authenticated;

-- Storage buckets are created in 20261220130000_align_v2.sql ("private" and "catalogue", the names lib/storage uses).
