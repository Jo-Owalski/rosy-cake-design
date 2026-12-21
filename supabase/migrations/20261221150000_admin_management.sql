-- Admin management from the dashboard (owner request 2026-12-21): list, invite, deactivate,
-- reactivate and remove admins. feussilassi@gmail.com is the protected super-owner (owner decision):
-- nobody can remove, deactivate or demote it. The rule is enforced here, in the database, and
-- again in the server actions; the UI only reflects it.
-- Additive. NOT APPLIED: dry-run only until the owner's go-ahead.

alter table admin_profiles add column if not exists email text;
alter table admin_profiles add column if not exists active boolean not null default true;
alter table admin_profiles add column if not exists protected boolean not null default false;
alter table admin_profiles add column if not exists invited_by text;
alter table admin_profiles add column if not exists invited_at timestamptz;

-- Copy each admin's email (for the list) and mark the super-owner, before the guard exists.
update admin_profiles a set email = u.email from auth.users u where u.id = a.user_id and a.email is null;
update admin_profiles a set protected = true, active = true, role = 'owner'
  from auth.users u where u.id = a.user_id and lower(u.email) = 'feussilassi@gmail.com';

-- Only active admins pass the checks used by the dashboard and every RLS policy.
create or replace function is_admin() returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from admin_profiles where user_id = auth.uid() and active) $$;

-- Guard:
--  * the protected admin can never be deleted, deactivated, demoted or unprotected;
--  * no one else can be made protected after this migration (only one super-owner);
--  * the last active admin cannot be removed or deactivated.
create or replace function guard_admin_profiles() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if old.protected then raise exception 'protected_admin' using errcode = 'P0001'; end if;
  elsif tg_op = 'UPDATE' then
    if old.protected and (not new.protected or not new.active or new.role <> 'owner' or new.user_id <> old.user_id) then
      raise exception 'protected_admin' using errcode = 'P0001';
    end if;
    if new.protected and not old.protected then raise exception 'protected_admin' using errcode = 'P0001'; end if;
  elsif tg_op = 'INSERT' then
    if new.protected then raise exception 'protected_admin' using errcode = 'P0001'; end if;
  end if;
  return coalesce(new, old);
end $$;

create or replace function guard_last_admin() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from admin_profiles where active) then
    raise exception 'last_admin' using errcode = 'P0001';
  end if;
  return null;
end $$;

drop trigger if exists admin_profiles_guard on admin_profiles;
create trigger admin_profiles_guard before insert or update or delete on admin_profiles
  for each row execute function guard_admin_profiles();
drop trigger if exists admin_profiles_last_admin on admin_profiles;
create constraint trigger admin_profiles_last_admin after update or delete on admin_profiles
  deferrable initially deferred for each row execute function guard_last_admin();
