-- WhatsApp template definitions and their Meta review state (owner request 2026-12-20).
-- Additive only: a new table; no existing row is changed. Not applied to any database yet.
-- One row per template and language. business_settings.data.whatsappTemplates keeps the
-- name per key in step (the senders read it); the app writes both in one transaction.

create table if not exists whatsapp_templates (
  key text not null check (key in ('paymentReminder','orderUpdate','marketing')),
  locale text not null check (locale in ('en','fr')),
  name text not null check (name ~ '^[a-z0-9_]{1,512}$'),
  category text not null check (category in ('UTILITY','MARKETING')),
  body text not null check (char_length(body) <= 1024),
  examples text[] not null default '{}',
  status text not null default 'draft' check (status in ('draft','pending','approved','rejected','paused','not_checked')),
  rejected_reason text,
  meta_template_id text,
  submitted_at timestamptz,
  last_checked_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (key, locale)
);

alter table whatsapp_templates enable row level security;
create policy "admin all" on whatsapp_templates for all using (is_admin()) with check (is_admin());
