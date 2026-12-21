-- Rosy Cake Design — schema v2 alignment (mirrors lib/db/types.ts version 2).
-- Adds: editable categories, server carts, document kinds (quote/receipt/final invoice),
-- conversation/message fields for human takeover, campaign templates/segments,
-- customer language preference (EN/FR requirement), storage buckets, and
-- hardens function privileges. Additive only: no drops of data-bearing objects.
-- NOT YET APPLIED to any Supabase project (see TASKS.md).

-- ------------------------------------------------------------ categories
create table categories (
  id text primary key default gen_random_uuid()::text,
  slug text not null unique,
  name text not null,
  description text not null default '',
  service text not null check (service in ('standard','custom','catering')),
  position int not null default 0,
  published boolean not null default true
);
insert into categories (slug, name, service, position) values
  ('cakes','Celebration cakes','standard',1), ('cupcakes','Cupcakes','standard',2),
  ('pastries','Pastries','standard',3), ('custom','Custom & wedding','custom',4), ('catering','Catering','catering',5)
on conflict (slug) do nothing;
-- products.category becomes a reference to an owner-editable category.
alter table products drop constraint if exists products_category_check;
alter table products add constraint products_category_fkey foreign key (category) references categories(slug) on update cascade;

-- ------------------------------------------------------------ carts (Commerce pattern; prices never stored)
create table carts (
  id text primary key default gen_random_uuid()::text,
  updated_at timestamptz not null default now()
);
create table cart_lines (
  id text primary key default gen_random_uuid()::text,
  cart_id text not null references carts(id) on delete cascade,
  product_id text not null references products(id),
  variant_id text not null references variants(id),
  quantity int not null check (quantity between 1 and 20),
  flavour text,
  inscription text check (char_length(inscription) <= 60)
);
create index on carts (updated_at);

-- ------------------------------------------------------------ documents
alter table invoices drop constraint if exists invoices_kind_check;
alter table invoices add constraint invoices_kind_check check (kind in ('quote','invoice','receipt','final_invoice'));
alter table invoices add column payment_id text references payments(id);
alter table invoices add column quote_id text references quotes(id);
alter table invoices add constraint receipt_has_payment check (kind <> 'receipt' or payment_id is not null);
-- Issued documents are immutable.
create function forbid_invoice_update() returns trigger language plpgsql as $$
begin raise exception 'issued documents are immutable'; end $$;
create trigger invoices_immutable before update or delete on invoices for each row execute function forbid_invoice_update();

create or replace function next_invoice_number(p_kind text) returns text language plpgsql security definer set search_path = public as $$
declare y int := extract(year from now() at time zone 'America/Edmonton'); n int;
begin
  insert into invoice_counters (year, last) values (y, 1)
    on conflict (year) do update set last = invoice_counters.last + 1
    returning last into n;
  return (case p_kind when 'quote' then 'QUO-' when 'receipt' then 'RCT-' else 'INV-' end) || y || '-' || lpad(n::text, 4, '0');
end $$;

-- ------------------------------------------------------------ conversations & messages
alter table conversations add column updated_at timestamptz not null default now();
alter table messages drop constraint if exists messages_origin_check;
alter table messages add constraint messages_origin_check check (origin in ('customer','assistant','owner_app','owner_dashboard','system'));
alter table messages add column media_keys text[] not null default '{}';
create unique index on conversations (contact_id, provider);

-- ------------------------------------------------------------ campaigns
alter table campaigns add column subject text not null default '';
alter table campaigns add column template_name text;
alter table campaigns add column segment_tags text[] not null default '{}';
alter table campaigns add column queued_at timestamptz;
alter table campaigns add constraint campaigns_status_check check (status in ('draft','queued','sending','sent'));
alter table campaigns add constraint whatsapp_needs_template check (channel <> 'whatsapp' or template_name is not null);
alter table campaign_recipients add column error text;
alter table campaign_recipients add constraint recipients_status_check check (status in ('queued','sent','skipped_no_consent','failed'));

-- ------------------------------------------------------------ language preference (EN/FR requirement)
alter table contacts add column preferred_locale text not null default 'en' check (preferred_locale in ('en','fr'));

-- ------------------------------------------------------------ RLS for new tables
alter table categories enable row level security;
alter table carts enable row level security;
alter table cart_lines enable row level security;
create policy "public reads published categories" on categories for select using (published);
create policy "admin all" on categories for all using (is_admin()) with check (is_admin());
-- carts / cart_lines: no anon policy. The server (secret key) reads them by the http-only cookie id.
-- Owners can see their own admin profile row (used by the dashboard); nobody else can read it.
create policy "self read admin profile" on admin_profiles for select using (user_id = auth.uid());

-- ------------------------------------------------------------ function privileges
-- SECURITY DEFINER functions are executable by PUBLIC by default in Postgres; lock them down.
revoke execute on function reserve_capacity(text, date, int, int, int) from public, anon, authenticated;
revoke execute on function next_invoice_number(text) from public, anon, authenticated;
revoke execute on function redeem_promotion(text, text) from public, anon, authenticated;
revoke execute on function claim_reminder_jobs(date, int) from public, anon, authenticated;
grant execute on function reserve_capacity(text, date, int, int, int) to service_role;
grant execute on function next_invoice_number(text) to service_role;
grant execute on function redeem_promotion(text, text) to service_role;
grant execute on function claim_reminder_jobs(date, int) to service_role;
revoke execute on function is_admin() from public, anon;
grant execute on function is_admin() to authenticated;

-- ------------------------------------------------------------ storage buckets
-- private: customer reference photos + WhatsApp media (owner/server only).
-- catalogue: product photos, served through /media/<key> by the app.
insert into storage.buckets (id, name, public) values ('private', 'private', false), ('catalogue', 'catalogue', false)
on conflict (id) do nothing;
create policy "admin manages private media" on storage.objects for all using (bucket_id = 'private' and is_admin()) with check (bucket_id = 'private' and is_admin());
create policy "admin manages catalogue media" on storage.objects for all using (bucket_id = 'catalogue' and is_admin()) with check (bucket_id = 'catalogue' and is_admin());
