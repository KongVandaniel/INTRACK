-- Owner-controlled multi-administrator access for INTRACK.
-- The first provisioned administrator remains the single Owner.
alter table public.admins
  add column role text not null default 'admin';

alter table public.admins
  add constraint admins_role_check check (role in ('owner', 'admin'));

update public.admins
set role = 'owner'
where id = (
  select id from public.admins
  order by created_at asc, id asc
  limit 1
);

create unique index admins_single_owner_uidx
  on public.admins ((role))
  where role = 'owner';

create table public.admin_invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  invited_by uuid not null references public.admins(id) on delete restrict,
  auth_user_id uuid unique references auth.users(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'revoked', 'expired')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  accepted_at timestamptz
);

create unique index admin_invitations_one_pending_email_uidx
  on public.admin_invitations (lower(email))
  where status = 'pending';

alter table public.admin_invitations enable row level security;
revoke all privileges on public.admin_invitations from public, anon, authenticated;
grant all privileges on public.admin_invitations to service_role;

-- Ensure the one-time bootstrap creates the original account as Owner.
create or replace function private.claim_first_admin(p_token text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_email text;
  v_confirmed_at timestamptz;
  v_expected_email text;
  v_token_hash text;
begin
  if v_user_id is null then raise exception 'Sign in before completing administrator setup.'; end if;
  select lower(u.email), u.email_confirmed_at into v_email, v_confirmed_at
  from auth.users u where u.id = v_user_id;
  select b.admin_email, b.token_hash into v_expected_email, v_token_hash
  from private.admin_bootstrap b where b.singleton = true and b.claimed_at is null for update;
  if not found then raise exception 'Administrator setup has already been completed.'; end if;
  if v_confirmed_at is null or v_email <> lower(v_expected_email) then
    raise exception 'Use the verified administrator email assigned to this INTRACK installation.';
  end if;
  if p_token is null or encode(extensions.digest(p_token, 'sha256'), 'hex') <> v_token_hash then
    raise exception 'Administrator setup verification failed.';
  end if;
  if exists(select 1 from public.admins) then raise exception 'An administrator already exists.'; end if;
  insert into public.admins(auth_user_id, email, display_name, active, role)
  values(v_user_id, v_email, 'Administrator', true, 'owner');
  update private.admin_bootstrap
  set claimed_at = now(), token_hash = encode(extensions.digest(gen_random_uuid()::text, 'sha256'), 'hex')
  where singleton = true;
end;
$$;

create or replace function private.is_active_owner_internal()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admins a
    where a.auth_user_id = (select auth.uid())
      and a.active = true
      and a.role = 'owner'
  );
$$;

create or replace function private.owner_list_admins_internal()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if not private.is_active_owner_internal() then
    raise exception 'Only the Owner can manage administrators.';
  end if;

  update public.admin_invitations
  set status = 'expired'
  where status = 'pending' and expires_at <= now();

  select jsonb_build_object(
    'admins',
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', a.id,
          'email', a.email,
          'display_name', a.display_name,
          'role', a.role,
          'active', a.active,
          'created_at', a.created_at
        ) order by a.created_at asc
      )
      from public.admins a
    ), '[]'::jsonb),
    'invitations',
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', i.id,
          'email', i.email,
          'status', i.status,
          'created_at', i.created_at,
          'expires_at', i.expires_at
        ) order by i.created_at desc
      )
      from public.admin_invitations i
      where i.status = 'pending'
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

create or replace function private.get_my_admin_invitation_internal()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_email text;
  v_confirmed_at timestamptz;
  v_result jsonb;
begin
  if v_user_id is null then return null; end if;

  select lower(u.email), u.email_confirmed_at
  into v_email, v_confirmed_at
  from auth.users u where u.id = v_user_id;

  if v_confirmed_at is null or v_email is null then return null; end if;

  select jsonb_build_object('email', i.email, 'expires_at', i.expires_at)
  into v_result
  from public.admin_invitations i
  where i.auth_user_id = v_user_id
    and lower(i.email) = v_email
    and i.status = 'pending'
    and i.expires_at > now()
  order by i.created_at desc
  limit 1;

  return v_result;
end;
$$;

create or replace function private.accept_admin_invitation_internal()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_email text;
  v_confirmed_at timestamptz;
  v_invitation_id uuid;
begin
  if v_user_id is null then raise exception 'Sign in with the invited email first.'; end if;

  select lower(u.email), u.email_confirmed_at
  into v_email, v_confirmed_at
  from auth.users u where u.id = v_user_id;

  if v_confirmed_at is null or v_email is null then
    raise exception 'Verify the invited email address before accepting this invitation.';
  end if;

  select i.id into v_invitation_id
  from public.admin_invitations i
  where i.auth_user_id = v_user_id
    and lower(i.email) = v_email
    and i.status = 'pending'
    and i.expires_at > now()
  for update;

  if v_invitation_id is null then
    raise exception 'No valid Owner-approved invitation was found for this account.';
  end if;

  if exists (select 1 from public.admins a where a.auth_user_id = v_user_id) then
    raise exception 'This account already has an administrator record.';
  end if;

  insert into public.admins(auth_user_id, email, display_name, active, role)
  values(v_user_id, v_email, split_part(v_email, '@', 1), true, 'admin');

  update public.admin_invitations
  set status = 'accepted', accepted_at = now()
  where id = v_invitation_id;
end;
$$;

create or replace function private.owner_set_admin_active_internal(
  p_admin_id uuid,
  p_active boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_active_owner_internal() then
    raise exception 'Only the Owner can manage administrators.';
  end if;
  if p_admin_id is null or p_active is null then
    raise exception 'Administrator and active status are required.';
  end if;

  update public.admins
  set active = p_active
  where id = p_admin_id and role = 'admin';

  if not found then
    raise exception 'That administrator could not be changed. The Owner account cannot be deactivated here.';
  end if;
end;
$$;

create or replace function private.owner_revoke_admin_invitation_internal(
  p_invitation_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_active_owner_internal() then
    raise exception 'Only the Owner can manage administrator invitations.';
  end if;

  update public.admin_invitations
  set status = 'revoked'
  where id = p_invitation_id and status = 'pending';

  if not found then
    raise exception 'The pending invitation was not found.';
  end if;
end;
$$;

-- Keep implementations in the non-exposed private schema.
revoke all on function private.is_active_owner_internal() from public, anon, authenticated;
revoke all on function private.owner_list_admins_internal() from public, anon, authenticated;
revoke all on function private.get_my_admin_invitation_internal() from public, anon, authenticated;
revoke all on function private.accept_admin_invitation_internal() from public, anon, authenticated;
revoke all on function private.owner_set_admin_active_internal(uuid, boolean) from public, anon, authenticated;
revoke all on function private.owner_revoke_admin_invitation_internal(uuid) from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.is_active_owner_internal() to authenticated;
grant execute on function private.owner_list_admins_internal() to authenticated;
grant execute on function private.get_my_admin_invitation_internal() to authenticated;
grant execute on function private.accept_admin_invitation_internal() to authenticated;
grant execute on function private.owner_set_admin_active_internal(uuid, boolean) to authenticated;
grant execute on function private.owner_revoke_admin_invitation_internal(uuid) to authenticated;

-- Public schema exposes only narrow invoker wrappers.
create or replace function public.owner_list_admins()
returns jsonb language sql security invoker set search_path = ''
as $$ select private.owner_list_admins_internal(); $$;

create or replace function public.get_my_admin_invitation()
returns jsonb language sql security invoker set search_path = ''
as $$ select private.get_my_admin_invitation_internal(); $$;

create or replace function public.accept_admin_invitation()
returns void language sql security invoker set search_path = ''
as $$ select private.accept_admin_invitation_internal(); $$;

create or replace function public.owner_set_admin_active(p_admin_id uuid, p_active boolean)
returns void language sql security invoker set search_path = ''
as $$ select private.owner_set_admin_active_internal(p_admin_id, p_active); $$;

create or replace function public.owner_revoke_admin_invitation(p_invitation_id uuid)
returns void language sql security invoker set search_path = ''
as $$ select private.owner_revoke_admin_invitation_internal(p_invitation_id); $$;

revoke all on function public.owner_list_admins() from public, anon, authenticated;
revoke all on function public.get_my_admin_invitation() from public, anon, authenticated;
revoke all on function public.accept_admin_invitation() from public, anon, authenticated;
revoke all on function public.owner_set_admin_active(uuid, boolean) from public, anon, authenticated;
revoke all on function public.owner_revoke_admin_invitation(uuid) from public, anon, authenticated;

grant execute on function public.owner_list_admins() to authenticated;
grant execute on function public.get_my_admin_invitation() to authenticated;
grant execute on function public.accept_admin_invitation() to authenticated;
grant execute on function public.owner_set_admin_active(uuid, boolean) to authenticated;
grant execute on function public.owner_revoke_admin_invitation(uuid) to authenticated;
