begin;

-- A Google identity is an application user in exactly one active role at a time.
-- Both role tables use the same transaction-scoped advisory lock so concurrent
-- activation requests cannot bypass the cross-table check.
create or replace function private.enforce_exclusive_active_identity_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.active is not true then
    return new;
  end if;

  perform pg_advisory_xact_lock(74622819023);

  if tg_table_name = 'admins' then
    if exists (
      select 1
      from public.interns i
      where i.active is true
        and (
          (new.auth_user_id is not null and i.auth_user_id = new.auth_user_id)
          or (
            new.email is not null
            and i.email is not null
            and lower(trim(i.email)) = lower(trim(new.email))
          )
        )
    ) then
      raise exception using
        errcode = 'P0001',
        message = 'This Google identity already has an active intern account. Deactivate the intern account before activating administrator access.';
    end if;
  elsif tg_table_name = 'interns' then
    if exists (
      select 1
      from public.admins a
      where a.active is true
        and (
          (new.auth_user_id is not null and a.auth_user_id = new.auth_user_id)
          or (
            new.email is not null
            and lower(trim(a.email)) = lower(trim(new.email))
          )
        )
    ) then
      raise exception using
        errcode = 'P0001',
        message = 'This Google identity already has an active administrator account. Deactivate administrator access before activating intern access.';
    end if;
  else
    raise exception 'Unexpected table for exclusive role guard: %', tg_table_name;
  end if;

  return new;
end;
$$;

revoke all on function private.enforce_exclusive_active_identity_role() from public, anon, authenticated;

drop trigger if exists a_enforce_exclusive_active_identity_role on public.admins;
create trigger a_enforce_exclusive_active_identity_role
before insert or update of active, email, auth_user_id
on public.admins
for each row
execute function private.enforce_exclusive_active_identity_role();

drop trigger if exists a_enforce_exclusive_active_identity_role on public.interns;
create trigger a_enforce_exclusive_active_identity_role
before insert or update of active, email, auth_user_id
on public.interns
for each row
execute function private.enforce_exclusive_active_identity_role();

-- Intern deactivation must never delete a Google Auth user that may still be
-- referenced by an inactive administrator record. Keep auth identities stable.
alter table public.admins
  drop constraint if exists admins_auth_user_id_fkey;

alter table public.admins
  add constraint admins_auth_user_id_fkey
  foreign key (auth_user_id)
  references auth.users(id)
  on delete restrict;

-- Fail early with a clear message when an active administrator attempts to
-- enter the intern identity-linking flow. The triggers above remain the
-- authoritative guard for every write path.
create or replace function private.link_intern_identity_internal()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_email text;
  v_provider text;
  v_providers jsonb;
  v_intern_id uuid;
begin
  if v_user_id is null then
    raise exception 'Sign in with your Google account first.';
  end if;

  select lower(trim(u.email)),
         coalesce(u.raw_app_meta_data->>'provider',''),
         coalesce(u.raw_app_meta_data->'providers','[]'::jsonb)
    into v_email, v_provider, v_providers
    from auth.users u
   where u.id = v_user_id
     and u.email_confirmed_at is not null;

  if v_email is null then
    raise exception 'A verified Google email address is required.';
  end if;

  if v_provider <> 'google' and not (v_providers ? 'google') then
    raise exception 'Use Google sign-in to access an intern account.';
  end if;

  if exists (
    select 1
    from public.admins a
    where a.active is true
      and (
        a.auth_user_id = v_user_id
        or lower(trim(a.email)) = v_email
      )
  ) then
    raise exception 'This Google account is already active as an Administrator. Ask the Owner to deactivate administrator access before using the intern account.';
  end if;

  select i.id
    into v_intern_id
    from public.interns i
   where lower(trim(i.email)) = v_email
     and i.active = true
     and (i.auth_user_id is null or i.auth_user_id = v_user_id)
   for update;

  if v_intern_id is null then
    raise exception 'This Google account is not linked to an active INTRACK intern. Contact an administrator.';
  end if;

  update public.interns
     set auth_user_id = v_user_id,
         updated_at = now()
   where id = v_intern_id
     and (auth_user_id is null or auth_user_id = v_user_id);

  return v_intern_id;
end;
$$;

revoke all on function private.link_intern_identity_internal() from public, anon, authenticated;

commit;
