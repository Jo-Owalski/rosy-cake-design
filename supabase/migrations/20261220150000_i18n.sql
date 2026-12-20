-- English + French. Additive only: new nullable/defaulted columns, no data is changed or removed.
-- English stays the source of truth; each `fr` object is an optional overlay that falls back to English.

-- Language an order was placed in (documents and reminders use it).
alter table orders add column if not exists locale text not null default 'en' check (locale in ('en','fr'));

-- French overlays for owner-edited content.
alter table products   add column if not exists fr jsonb; -- { name, summary, description, allergenNote, flavours[] }
alter table variants   add column if not exists fr jsonb; -- { label, servings }
alter table categories add column if not exists fr jsonb; -- { name, description }
alter table campaigns  add column if not exists fr jsonb; -- { subject, body }
-- business_settings keeps everything in its single `data` jsonb row: French settings live under data.fr (no column needed).

-- contacts.preferred_locale was added in 20261220130000_align_v2.sql.
