-- Rosy Cake Design — schema v3 alignment with lib/db/types.ts (audit 2026-12-21).
-- Additive only, for an empty project. NOT YET APPLIED (applied with the Supabase CLI only after
-- the owner's explicit go-ahead; see docs/SUPABASE-ADAPTER-PLAN.md).

-- Products: illustration tone used until real photos exist.
alter table products add column if not exists placeholder_tone text not null default 'rose'
  check (placeholder_tone in ('rose','sage','chocolate','brass'));

-- Product photos: intrinsic size for next/image (layout without shift).
alter table product_media add column if not exists width int not null default 0 check (width >= 0);
alter table product_media add column if not exists height int not null default 0 check (height >= 0);

-- Order numbers come from the database sequence (RCD-1001, RCD-1002…), never from the client.
create or replace function next_order_number() returns text language sql security definer set search_path = public as
$$ select 'RCD-' || nextval('order_number_seq')::text $$;
revoke execute on function next_order_number() from public, anon, authenticated;
grant execute on function next_order_number() to service_role;

-- Single-row settings: the server reads and writes it with the secret key; admins may read it.
comment on table business_settings is 'Singleton (id = 1). data holds lib/db/types.ts BusinessSettings as JSON.';

-- Keep the order of lines as the customer and owner entered them.
alter table order_items add column if not exists position int not null default 0;
alter table cart_lines add column if not exists position int not null default 0;
alter table order_history add column if not exists seq int not null default 0;

-- Number sequences used by the app (orders RCD-…, documents QUO/INV/RCT-…), one row per key.
create table if not exists app_counters (key text primary key, value int not null default 0);
alter table app_counters enable row level security;
create policy "admin all" on app_counters for all using (is_admin()) with check (is_admin());

-- Messages recorded by the mock email/WhatsApp providers (nothing is sent while live sends are off).
create table if not exists outbox_messages (
  id text primary key,
  channel text not null check (channel in ('email','whatsapp')),
  to_address text not null,
  subject text,
  body text not null,
  purpose text not null check (purpose in ('transactional','marketing')),
  provider text not null check (provider in ('mock','resend','meta')),
  provider_message_id text,
  status text not null check (status in ('sent','failed')),
  created_at timestamptz not null default now()
);
alter table outbox_messages enable row level security;
create policy "admin all" on outbox_messages for all using (is_admin()) with check (is_admin());

-- Orders and carts keep working when the owner removes a size from a product: order lines are
-- snapshots (name, label, price), so the link is cleared; cart lines for a removed size go away.
alter table order_items drop constraint if exists order_items_variant_id_fkey;
alter table order_items add constraint order_items_variant_id_fkey foreign key (variant_id) references variants(id) on delete set null;
alter table cart_lines drop constraint if exists cart_lines_variant_id_fkey;
alter table cart_lines add constraint cart_lines_variant_id_fkey foreign key (variant_id) references variants(id) on delete cascade;

-- A customer's language stays unknown (null) until they choose it or write clearly in one language:
-- the WhatsApp assistant learns it from the first clear message and never flips a saved choice.
-- Messages to a customer with no saved language use English (as the app does today).
alter table contacts alter column preferred_locale drop not null;
alter table contacts alter column preferred_locale drop default;
