-- Contact writes as all-or-nothing database functions (repository layer, method B).
-- Server-only (secret key). Additive. NOT YET APPLIED (Supabase CLI after the owner's go-ahead).

-- Upserts contacts and replaces their tags, plus one audit entry. Used for edits (numbers, tags)
-- and for imports. Unique phone / WhatsApp / email numbers are enforced by the table constraints:
-- a duplicate makes the whole call fail and nothing is written.
create or replace function save_contacts(contacts jsonb, tags jsonb, audit jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into contacts (id, name, phone_e164, whatsapp_e164, email, created_at, preferred_locale)
  select r.id, r.name, r.phone_e164, r.whatsapp_e164, r.email, coalesce(r.created_at, now()), coalesce(r.preferred_locale, 'en')
  from jsonb_populate_recordset(null::contacts, contacts) r
  on conflict (id) do update set name = excluded.name, phone_e164 = excluded.phone_e164,
    whatsapp_e164 = excluded.whatsapp_e164, email = excluded.email, preferred_locale = excluded.preferred_locale;

  delete from contact_tags t where t.contact_id in (select x->>'id' from jsonb_array_elements(contacts) x);
  insert into contact_tags (contact_id, tag)
  select r.contact_id, r.tag from jsonb_populate_recordset(null::contact_tags, tags) r
  on conflict do nothing;

  insert into audit_events (id, at, actor, action, target, meta)
  values (audit->>'id', coalesce((audit->>'at')::timestamptz, now()), audit->>'actor', audit->>'action', audit->>'target', coalesce(audit->'meta', '{}'));
end $$;

revoke execute on function save_contacts(jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function save_contacts(jsonb, jsonb, jsonb) to service_role;
