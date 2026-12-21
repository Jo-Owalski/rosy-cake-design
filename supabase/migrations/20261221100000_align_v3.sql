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
