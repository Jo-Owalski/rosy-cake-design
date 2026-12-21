-- Catalogue writes as all-or-nothing database functions (repository layer, method B).
-- Called only by the server with the secret key (lib/db/repos/supabase.ts). Additive.
-- NOT YET APPLIED (Supabase CLI after the owner's explicit go-ahead).

-- Product with its sizes and photos, plus the audit entry, in one transaction.
-- p, variants, media and audit use the column names of their tables (lib/db/supabase/mapping.ts).
create or replace function save_product(p jsonb, variants jsonb, media jsonb, audit jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare pid text := p->>'id';
begin
  insert into products (id, slug, name, category, summary, description, pricing, flavours, allows_inscription,
                        lead_time_days, deposit_bps, capacity_units, allergen_note, published, featured, placeholder_tone, fr)
  select r.id, r.slug, r.name, r.category, r.summary, r.description, r.pricing, coalesce(r.flavours, '{}'), coalesce(r.allows_inscription, false),
         r.lead_time_days, r.deposit_bps, coalesce(r.capacity_units, 1), coalesce(r.allergen_note, ''), coalesce(r.published, false),
         coalesce(r.featured, false), coalesce(r.placeholder_tone, 'rose'), r.fr
  from jsonb_populate_record(null::products, p) r
  on conflict (id) do update set
    slug = excluded.slug, name = excluded.name, category = excluded.category, summary = excluded.summary,
    description = excluded.description, pricing = excluded.pricing, flavours = excluded.flavours,
    allows_inscription = excluded.allows_inscription, lead_time_days = excluded.lead_time_days,
    deposit_bps = excluded.deposit_bps, capacity_units = excluded.capacity_units, allergen_note = excluded.allergen_note,
    published = excluded.published, featured = excluded.featured, placeholder_tone = excluded.placeholder_tone, fr = excluded.fr;

  -- Sizes: removed ones go (order lines keep their snapshot), the rest are upserted in order.
  delete from variants v where v.product_id = pid
    and v.id not in (select x->>'id' from jsonb_array_elements(variants) x);
  insert into variants (id, product_id, label, servings, price_cents, position, fr)
  select r.id, pid, r.label, coalesce(r.servings, ''), r.price_cents, coalesce(r.position, 0), r.fr
  from jsonb_populate_recordset(null::variants, variants) r
  on conflict (id) do update set label = excluded.label, servings = excluded.servings,
    price_cents = excluded.price_cents, position = excluded.position, fr = excluded.fr;

  -- Photos (files stay in storage; only the link is removed).
  delete from product_media m where m.product_id = pid
    and m.id not in (select x->>'id' from jsonb_array_elements(media) x);
  insert into product_media (id, product_id, storage_path, alt, position, width, height)
  select r.id, pid, r.storage_path, r.alt, coalesce(r.position, 0), coalesce(r.width, 0), coalesce(r.height, 0)
  from jsonb_populate_recordset(null::product_media, media) r
  on conflict (id) do update set storage_path = excluded.storage_path, alt = excluded.alt,
    position = excluded.position, width = excluded.width, height = excluded.height;

  insert into audit_events (id, at, actor, action, target, meta)
  values (audit->>'id', coalesce((audit->>'at')::timestamptz, now()), audit->>'actor', audit->>'action', audit->>'target', coalesce(audit->'meta', '{}'));
end $$;

-- Category plus its audit entry. A slug change cascades to products (foreign key on update cascade).
create or replace function save_category(c jsonb, audit jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into categories (id, slug, name, description, service, position, published, fr)
  select r.id, r.slug, r.name, coalesce(r.description, ''), r.service, coalesce(r.position, 0), coalesce(r.published, true), r.fr
  from jsonb_populate_record(null::categories, c) r
  on conflict (id) do update set slug = excluded.slug, name = excluded.name, description = excluded.description,
    service = excluded.service, position = excluded.position, published = excluded.published, fr = excluded.fr;
  insert into audit_events (id, at, actor, action, target, meta)
  values (audit->>'id', coalesce((audit->>'at')::timestamptz, now()), audit->>'actor', audit->>'action', audit->>'target', coalesce(audit->'meta', '{}'));
end $$;

revoke execute on function save_product(jsonb, jsonb, jsonb, jsonb) from public, anon, authenticated;
revoke execute on function save_category(jsonb, jsonb) from public, anon, authenticated;
grant execute on function save_product(jsonb, jsonb, jsonb, jsonb) to service_role;
grant execute on function save_category(jsonb, jsonb) to service_role;
