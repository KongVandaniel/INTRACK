-- Switch INTRACK intern identity linking from Microsoft Azure to Google OAuth.
-- Additive and safe for existing admin accounts; role records and auth user IDs are unchanged.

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
