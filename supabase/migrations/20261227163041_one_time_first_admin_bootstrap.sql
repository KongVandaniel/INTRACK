-- One-time first-administrator claim. The token is stored only as a SHA-256 hash.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create table private.admin_bootstrap (
  singleton boolean primary key default true check (singleton),
  admin_email text not null,
  token_hash text not null,
  claimed_at timestamptz
);
revoke all on private.admin_bootstrap from public, anon, authenticated;

insert into private.admin_bootstrap(singleton, admin_email, token_hash)
values (true, 'vandaniel168@gmail.com', '800837574b6d931eb84237abcc3691e8d1828160fc430ddb59040735b4f6671a');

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
  insert into public.admins(auth_user_id, email, display_name, active)
  values(v_user_id, v_email, 'Administrator', true);
  update private.admin_bootstrap set claimed_at = now(), token_hash = encode(extensions.digest(gen_random_uuid()::text, 'sha256'), 'hex')
  where singleton = true;
end;
$$;
revoke all on function private.claim_first_admin(text) from public, anon;
grant execute on function private.claim_first_admin(text) to authenticated;

-- Invoker wrapper keeps the privileged implementation outside the exposed API schema.
create or replace function public.claim_first_admin(p_token text)
returns void
language sql
security invoker
set search_path = ''
as $$ select private.claim_first_admin(p_token); $$;
revoke all on function public.claim_first_admin(text) from public, anon;
grant execute on function public.claim_first_admin(text) to authenticated;
