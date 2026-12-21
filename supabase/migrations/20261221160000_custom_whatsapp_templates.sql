-- The owner's own WhatsApp MARKETING templates for promotions and announcements (owner request
-- 2026-12-21), next to the 3 templates the app sends itself. Additive. NOT APPLIED: dry-run only
-- until the owner's go-ahead.

-- Keys: the 3 app templates, or custom_<name> for the owner's own.
alter table whatsapp_templates drop constraint if exists whatsapp_templates_key_check;
alter table whatsapp_templates add constraint whatsapp_templates_key_check
  check (key in ('paymentReminder','orderUpdate','marketing') or (key ~ '^custom_[a-z0-9_]+$' and char_length(key) <= 67));
-- Owner's title shown in the dashboard ("Promo code", "Mother's Day").
alter table whatsapp_templates add column if not exists label text check (label is null or char_length(label) <= 80);

-- Values for {{2}}, {{3}}… of a campaign's template ({{1}} is each contact's first name).
alter table campaigns add column if not exists template_params text[] default '{}';
