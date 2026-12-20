-- FICTIONAL catalogue for a hosted Supabase test project. Never run against production with real data.
insert into business_settings (id, data) values (1, '{"isDemoData": true, "brand": {"name": "Rosy Cake Design"}}') on conflict (id) do nothing;

insert into products (slug, name, category, summary, pricing, flavours, allows_inscription, lead_time_days, capacity_units, published, featured, allergen_note) values
  ('vanilla-celebration-cake', 'Vanilla Celebration Cake', 'cakes', 'Vanilla sponge, buttercream, fresh florals.', 'fixed', '{"Vanilla bean","Raspberry","Salted caramel"}', true, 3, 1, true, true, 'Contains wheat, dairy, eggs.'),
  ('cupcakes-dozen', 'Cupcakes — by the dozen', 'cupcakes', 'Twelve cupcakes, one flavour per dozen.', 'fixed', '{"Vanilla","Chocolate","Pistachio","Lemon"}', false, 2, 1, true, true, 'Contains wheat, dairy, eggs.'),
  ('wedding-cakes', 'Wedding Cakes', 'custom', 'Tiered designs, priced by quote.', 'quote', '{}', false, 30, 3, true, false, 'Discussed during design.'),
  ('catering', 'Dessert Catering', 'catering', 'Dessert tables for events.', 'quote', '{}', false, 14, 2, true, false, 'Discussed during planning.')
on conflict (slug) do nothing;

insert into variants (product_id, label, servings, price_cents, position)
select id, '6" round', '8–10 servings', 8500, 0 from products where slug = 'vanilla-celebration-cake'
union all select id, '8" round', '14–18 servings', 12000, 1 from products where slug = 'vanilla-celebration-cake'
union all select id, '12 cupcakes', '12 pieces', 3600, 0 from products where slug = 'cupcakes-dozen';
