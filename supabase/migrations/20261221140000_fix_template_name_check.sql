-- Fix: Postgres regular expressions allow at most 255 repetitions, so the original check
-- name ~ '^[a-z0-9_]{1,512}$' fails on every insert ("invalid repetition count(s)").
-- Same rule (lowercase letters, digits, underscores; up to 512 characters), written so Postgres
-- accepts it. Found while loading the demo data into the project (2026-12-21); nothing was
-- written by that attempt (the whole commit rolled back).
alter table whatsapp_templates drop constraint if exists whatsapp_templates_name_check;
alter table whatsapp_templates add constraint whatsapp_templates_name_check
  check (name ~ '^[a-z0-9_]+$' and char_length(name) <= 512);
