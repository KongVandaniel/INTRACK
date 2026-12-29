-- Google-only administrator invitation acceptance and OAuth reauthentication.
-- Existing Auth user IDs and administrator records are preserved.

begin;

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
  v_providers jsonb;
  v_display_name text;
  v_invitation_id uuid;
begin
  if v_user_id is null then
    raise exception 'Sign in with the invited Google account first.';
  end if;

  select lower(u.email),
         u.email_confirmed_at,
         coalesce(u.raw_app_meta_data->'providers', '[]'::jsonb),
         nullif(trim(coalesce(u.raw_user_meta_data->>'full_name', '')), '')
    into v_email, v_confirmed_at, v_providers, v_display_name
    from auth.users u
   where u.id = v_user_id;

  if v_confirmed_at is null or v_email is null then
    raise exception 'A verified Google email address is required.';
  end if;

  if not (v_providers ? 'google') then
    raise exception 'Continue with Google using the invited email address to accept this invitation.';
  end if;

  select i.id
    into v_invitation_id
    from public.admin_invitations i
   where i.auth_user_id = v_user_id
     and lower(i.email) = v_email
     and i.status = 'pending'
     and i.expires_at > now()
   for update;

  if v_invitation_id is null then
    raise exception 'No valid Owner-approved invitation was found for this Google account.';
  end if;

  if exists (select 1 from public.admins a where a.auth_user_id = v_user_id) then
    raise exception 'This account already has an administrator record. Contact the Owner.';
  end if;

  insert into public.admins(auth_user_id, email, display_name, active, role)
  values (
    v_user_id,
    v_email,
    coalesce(v_display_name, split_part(v_email, '@', 1)),
    true,
    'admin'
  );

  update public.admin_invitations
     set status = 'accepted', accepted_at = now()
   where id = v_invitation_id;
end;
$$;

create or replace function private.owner_transfer_ownership_internal(
  p_target_admin_id uuid,
  p_confirm_email text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_auth_time numeric := nullif((select auth.jwt() ->> 'auth_time'), '')::numeric;
  v_owner public.admins%rowtype;
  v_target public.admins%rowtype;
  v_providers jsonb;
begin
  if v_user_id is null then
    raise exception 'Sign in as the current Owner before transferring ownership.';
  end if;

  select coalesce(u.raw_app_meta_data->'providers', '[]'::jsonb)
    into v_providers
    from auth.users u
   where u.id = v_user_id;

  if not (coalesce(v_providers, '[]'::jsonb) ? 'google') then
    raise exception 'Ownership transfer requires your registered Google account.';
  end if;

  if v_auth_time is null
     or v_auth_time < extract(epoch from (now() - interval '5 minutes'))
     or v_auth_time > extract(epoch from (now() + interval '30 seconds')) then
    raise exception 'For security, verify your Google account again before transferring ownership.';
  end if;

  perform pg_advisory_xact_lock(74622819021);

  select *
    into v_owner
    from public.admins
   where auth_user_id = v_user_id
     and active = true
     and role = 'owner'
   for update;

  if not found then
    raise exception 'Only the active Owner can transfer ownership.';
  end if;

  if p_target_admin_id is null or p_target_admin_id = v_owner.id then
    raise exception 'Choose a different active Administrator as the new Owner.';
  end if;

  select *
    into v_target
    from public.admins
   where id = p_target_admin_id
   for update;

  if not found or v_target.role <> 'admin' or v_target.active <> true then
    raise exception 'The selected account must be an active Administrator.';
  end if;

  if lower(trim(coalesce(p_confirm_email, ''))) <> lower(v_target.email) then
    raise exception 'The confirmation email does not match the selected Administrator.';
  end if;

  update public.admins
     set role = 'admin'
   where id = v_owner.id and role = 'owner';

  if not found then
    raise exception 'The current Owner account changed. Refresh and try again.';
  end if;

  update public.admins
     set role = 'owner'
   where id = v_target.id
     and role = 'admin'
     and active = true;

  if not found then
    raise exception 'The selected Administrator is no longer eligible for ownership.';
  end if;

  insert into private.owner_transfer_audit (
    former_owner_admin_id,
    new_owner_admin_id,
    former_owner_email,
    new_owner_email,
    transferred_by_auth_user_id
  )
  values (
    v_owner.id,
    v_target.id,
    v_owner.email,
    v_target.email,
    v_user_id
  );
end;
$$;

create or replace function public.record_my_attendance_action(
  p_session_id uuid,
  p_action text,
  p_latitude double precision,
  p_longitude double precision,
  p_accuracy double precision
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_intern public.interns%rowtype;
  v_date date := (now() at time zone 'Asia/Phnom_Penh')::date;
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in with your registered Google account before recording attendance.';
  end if;

  select *
    into v_intern
    from public.interns i
   where i.auth_user_id = (select auth.uid())
     and i.active = true
   for update;

  if not found then
    raise exception 'Your intern account is inactive or not registered.';
  end if;

  if p_action = 'check_in' and exists (
    select 1
      from public.leave_requests lr
     where lr.intern_id = v_intern.id
       and lr.status = 'approved'
       and v_date between lr.start_date and lr.end_date
       and (cardinality(lr.session_ids) = 0 or p_session_id = any(lr.session_ids))
  ) then
    raise exception 'You have approved leave for this date and session.';
  end if;

  return private.record_attendance_action_internal(
    v_intern.id,
    p_session_id,
    p_action,
    p_latitude,
    p_longitude,
    p_accuracy
  );
end;
$$;

commit;
