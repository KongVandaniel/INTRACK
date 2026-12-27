-- Safe, single-owner handoff for INTRACK.
-- Ownership moves to an already-active Administrator; the previous Owner remains
-- active as an Administrator. The entire swap and its audit record commit atomically.

create table private.owner_transfer_audit (
  id uuid primary key default gen_random_uuid(),
  former_owner_admin_id uuid not null references public.admins(id) on delete restrict,
  new_owner_admin_id uuid not null references public.admins(id) on delete restrict,
  former_owner_email text not null,
  new_owner_email text not null,
  transferred_by_auth_user_id uuid not null,
  transferred_at timestamptz not null default now()
);

alter table private.owner_transfer_audit enable row level security;
revoke all on table private.owner_transfer_audit from public, anon, authenticated;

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
  v_amr jsonb := coalesce((select auth.jwt() -> 'amr'), '[]'::jsonb);
  v_owner public.admins%rowtype;
  v_target public.admins%rowtype;
begin
  if v_user_id is null then
    raise exception 'Sign in as the current Owner before transferring ownership.';
  end if;

  -- Require a recent, successful password sign-in even when this RPC is called
  -- directly, outside the website's confirmation form.
  if not exists (
    select 1
    from jsonb_array_elements(v_amr) as amr_entry(method)
    where method ->> 'method' = 'password'
      and (method ->> 'timestamp')::numeric >=
        extract(epoch from (now() - interval '5 minutes'))
      and (method ->> 'timestamp')::numeric <=
        extract(epoch from (now() + interval '30 seconds'))
  ) then
    raise exception 'For security, re-enter your current Owner password and try again.';
  end if;

  -- Serialize ownership changes so two simultaneous transfers cannot race.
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

  -- The partial unique index on role='owner' remains satisfied throughout.
  -- PostgreSQL commits both role changes and the audit record as one transaction.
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

revoke all on function private.owner_transfer_ownership_internal(uuid, text)
  from public, anon, authenticated;
grant execute on function private.owner_transfer_ownership_internal(uuid, text)
  to authenticated;

create or replace function public.owner_transfer_ownership(
  p_target_admin_id uuid,
  p_confirm_email text
)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.owner_transfer_ownership_internal(p_target_admin_id, p_confirm_email);
$$;

revoke all on function public.owner_transfer_ownership(uuid, text)
  from public, anon, authenticated;
grant execute on function public.owner_transfer_ownership(uuid, text)
  to authenticated;
