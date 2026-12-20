-- Separate contact phone and WhatsApp number (owner request 2026-12-20). Additive only:
-- no existing row is changed by this migration. Not applied to any database yet.
--
-- contacts.phone_e164     = contact number (calls, documents)
-- contacts.whatsapp_e164  = WhatsApp number; every WhatsApp send uses this column only.
-- Backfilling whatsapp_e164 from phone_e164 for existing contacts is a separate, explicit data
-- step to run only with the owner's approval:
--   update contacts set whatsapp_e164 = phone_e164 where whatsapp_e164 is null and phone_e164 is not null;

alter table contacts add column if not exists whatsapp_e164 text;
create unique index if not exists contacts_whatsapp_e164_key on contacts (whatsapp_e164) where whatsapp_e164 is not null;

-- business_settings keeps everything in its single `data` jsonb row: the WhatsApp Business
-- number lives under data.whatsappBusinessE164 (no column needed).
