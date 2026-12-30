-- INTRACK V2: authenticated intern identities, read-only self-service data, leave workflow.
-- Additive migration: preserves all current attendance and administrator data.

begin;

alter table public.interns
  add column if not exists email text,
  add column if not exists auth_user_id uuid references auth.users(id) on delete set null;

create unique index if not exists interns_auth_user_id_unique
  on public.interns(auth_user_id)
  where auth_user_id is not null;

create unique index if not exists interns_email_lower_unique
  on public.interns(lower(email))
  where email is not null;

create table if not exists public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  intern_id uuid not null references public.interns(id) on delete restrict,
  start_date date not null,
  end_date date not null,
  session_ids uuid[] not null default '{}'::uuid[],
  reason text not null,
  status text not null default 'pending'
    check (status in ('pending','approved','rejected','cancelled')),
  reviewed_by_admin_id uuid references public.admins(id) on delete restrict,
  reviewed_at timestamptz,
  decision_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint leave_request_date_order check (end_date >= start_date),
  constraint leave_request_reason_length check (char_length(trim(reason)) between 5 and 1000),
  constraint leave_request_decision_consistency check (
    (status in ('pending','cancelled') and reviewed_by_admin_id is null and reviewed_at is null)
    or (status in ('approved','rejected') and reviewed_by_admin_id is not null and reviewed_at is not null)
  )
);

create index if not exists leave_requests_intern_dates_idx
  on public.leave_requests(intern_id, start_date desc, end_date);
create index if not exists leave_requests_status_dates_idx
  on public.leave_requests(status, start_date, end_date);

create table if not exists private.leave_request_audit (
  id uuid primary key default gen_random_uuid(),
  leave_request_id uuid not null references public.leave_requests(id) on delete restrict,
  actor_admin_id uuid references public.admins(id) on delete restrict,
  actor_intern_id uuid references public.interns(id) on delete restrict,
  action text not null,
  reason text not null,
  before_data jsonb not null,
  after_data jsonb not null,
  created_at timestamptz not null default now()
);
alter table private.leave_request_audit enable row level security;
revoke all on table private.leave_request_audit from public, anon, authenticated;

alter table public.leave_requests enable row level security;
revoke all on table public.leave_requests from public, anon;
grant select on public.leave_requests to authenticated;

drop policy if exists leave_requests_read_own_or_admin on public.leave_requests;
create policy leave_requests_read_own_or_admin
  on public.leave_requests for select to authenticated
  using (
    public.is_active_admin()
    or exists (
      select 1 from public.interns i
      where i.id = leave_requests.intern_id
        and i.auth_user_id = (select auth.uid())
        and i.active = true
    )
  );

-- Interns can read only their own active roster record.
drop policy if exists interns_read_self on public.interns;
create policy interns_read_self
  on public.interns for select to authenticated
  using (auth_user_id = (select auth.uid()) and active = true);

-- Interns can read only their own attendance and active session assignments.
drop policy if exists attendance_read_self on public.attendance;
create policy attendance_read_self
  on public.attendance for select to authenticated
  using (
    exists (
      select 1 from public.interns i
      where i.id = attendance.intern_id
        and i.auth_user_id = (select auth.uid())
        and i.active = true
    )
  );

drop policy if exists assignments_read_self on public.intern_session_assignments;
create policy assignments_read_self
  on public.intern_session_assignments for select to authenticated
  using (
    active = true and exists (
      select 1 from public.interns i
      where i.id = intern_session_assignments.intern_id
        and i.auth_user_id = (select auth.uid())
        and i.active = true
    )
  );

drop policy if exists sessions_read_assigned_intern on public.sessions;
create policy sessions_read_assigned_intern
  on public.sessions for select to authenticated
  using (
    exists (
      select 1
      from public.intern_session_assignments a
      join public.interns i on i.id = a.intern_id
      where a.session_id = sessions.id
        and a.active = true and i.active = true
        and i.auth_user_id = (select auth.uid())
    )
  );

drop policy if exists schedules_read_assigned_intern on public.session_schedules;
create policy schedules_read_assigned_intern
  on public.session_schedules for select to authenticated
  using (
    exists (
      select 1
      from public.intern_session_assignments a
      join public.interns i on i.id = a.intern_id
      where a.session_id = session_schedules.session_id
        and a.active = true and i.active = true
        and i.auth_user_id = (select auth.uid())
    )
  );

-- Enforce the active-intern capacity atomically at the database boundary.
create or replace function private.enforce_active_intern_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_active_count integer;
begin
  if new.active is true then
    perform pg_advisory_xact_lock(74622819022);
    select count(*)::integer
      into v_active_count
      from public.interns i
      where i.active = true
        and i.id <> new.id;
    if v_active_count >= 20 then
      raise exception 'INTRACK supports a maximum of 20 active interns.';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.enforce_active_intern_limit() from public, anon, authenticated;

drop trigger if exists enforce_active_intern_limit on public.interns;
create trigger enforce_active_intern_limit
  before insert or update of active on public.interns
  for each row execute function private.enforce_active_intern_limit();

-- Only a confirmed Microsoft Azure identity can claim a pre-provisioned intern email.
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
    raise exception 'Sign in with your organization Microsoft account first.';
  end if;

  select lower(trim(u.email)),
         coalesce(u.raw_app_meta_data->>'provider',''),
         coalesce(u.raw_app_meta_data->'providers','[]'::jsonb)
    into v_email, v_provider, v_providers
    from auth.users u
   where u.id = v_user_id
     and u.email_confirmed_at is not null;

  if v_email is null then
    raise exception 'A verified Microsoft work email is required.';
  end if;

  if v_provider <> 'azure' and not (v_providers ? 'azure') then
    raise exception 'Use Microsoft 365 sign-in to access an intern account.';
  end if;

  select i.id
    into v_intern_id
    from public.interns i
   where lower(trim(i.email)) = v_email
     and i.active = true
     and (i.auth_user_id is null or i.auth_user_id = v_user_id)
   for update;

  if v_intern_id is null then
    raise exception 'This Microsoft account is not linked to an active INTRACK intern. Contact an administrator.';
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

create or replace function public.link_intern_identity()
returns uuid
language sql
security definer
set search_path = ''
as $$
  select private.link_intern_identity_internal();
$$;
revoke all on function public.link_intern_identity() from public, anon;
grant execute on function public.link_intern_identity() to authenticated;

-- The browser never supplies an intern ID. Identity is derived from auth.uid().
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
    raise exception 'Sign in with your Microsoft 365 account before recording attendance.';
  end if;

  select * into v_intern
    from public.interns i
   where i.auth_user_id = (select auth.uid())
     and i.active = true
   for update;

  if not found then
    raise exception 'Your intern account is inactive or not registered.';
  end if;

  if p_action = 'check_in' and exists (
    select 1 from public.leave_requests lr
    where lr.intern_id = v_intern.id
      and lr.status = 'approved'
      and v_date between lr.start_date and lr.end_date
      and (cardinality(lr.session_ids) = 0 or p_session_id = any(lr.session_ids))
  ) then
    raise exception 'You have approved leave for this date and session.';
  end if;

  return private.record_attendance_action_internal(
    v_intern.id, p_session_id, p_action, p_latitude, p_longitude, p_accuracy
  );
end;
$$;
revoke all on function public.record_my_attendance_action(uuid,text,double precision,double precision,double precision) from public, anon;
grant execute on function public.record_my_attendance_action(uuid,text,double precision,double precision,double precision) to authenticated;

create or replace function public.create_my_leave_request(
  p_start_date date,
  p_end_date date,
  p_reason text,
  p_session_ids uuid[] default '{}'::uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_intern public.interns%rowtype;
  v_request_id uuid;
  v_reason text := trim(coalesce(p_reason,''));
  v_today date := (now() at time zone 'Asia/Phnom_Penh')::date;
  v_sessions uuid[] := coalesce(p_session_ids,'{}'::uuid[]);
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in before submitting a permission request.';
  end if;

  select * into v_intern
    from public.interns i
   where i.auth_user_id = (select auth.uid()) and i.active = true;
  if not found then
    raise exception 'An active intern account is required.';
  end if;

  if p_start_date is null or p_end_date is null or p_end_date < p_start_date or p_start_date < v_today then
    raise exception 'Choose a valid future date or date range.';
  end if;
  if char_length(v_reason) < 5 or char_length(v_reason) > 1000 then
    raise exception 'Please provide a reason between 5 and 1,000 characters.';
  end if;

  if cardinality(v_sessions) > 0 and exists (
    select 1 from unnest(v_sessions) requested(session_id)
    where not exists (
      select 1 from public.intern_session_assignments a
      where a.intern_id = v_intern.id
        and a.session_id = requested.session_id
        and a.active = true
    )
  ) then
    raise exception 'A selected session is not assigned to your account.';
  end if;

  insert into public.leave_requests(intern_id,start_date,end_date,session_ids,reason)
  values(v_intern.id,p_start_date,p_end_date,v_sessions,v_reason)
  returning id into v_request_id;

  insert into private.leave_request_audit(
    leave_request_id,actor_intern_id,action,reason,before_data,after_data
  )
  select v_request_id,v_intern.id,'submitted','Submitted by intern','{}'::jsonb,to_jsonb(lr)
  from public.leave_requests lr
  where lr.id=v_request_id;

  return v_request_id;
end;
$$;
revoke all on function public.create_my_leave_request(date,date,text,uuid[]) from public, anon;
grant execute on function public.create_my_leave_request(date,date,text,uuid[]) to authenticated;

create or replace function public.cancel_my_leave_request(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_intern_id uuid;
  v_before jsonb;
  v_after jsonb;
begin
  select id into v_intern_id from public.interns
   where auth_user_id = (select auth.uid()) and active = true;
  if v_intern_id is null then raise exception 'An active intern account is required.'; end if;

  select to_jsonb(lr) into v_before
    from public.leave_requests lr
   where lr.id = p_request_id and lr.intern_id = v_intern_id
   for update;
  if v_before is null then raise exception 'Permission request not found.'; end if;
  if v_before->>'status' <> 'pending' then
    raise exception 'Only pending permission requests can be cancelled.';
  end if;

  update public.leave_requests set status='cancelled', updated_at=now()
   where id=p_request_id and intern_id=v_intern_id;
  select to_jsonb(lr) into v_after from public.leave_requests lr where lr.id=p_request_id;

  insert into private.leave_request_audit(leave_request_id,actor_intern_id,action,reason,before_data,after_data)
  values(p_request_id,v_intern_id,'cancelled','Cancelled by intern',v_before,v_after);
end;
$$;
revoke all on function public.cancel_my_leave_request(uuid) from public, anon;
grant execute on function public.cancel_my_leave_request(uuid) to authenticated;

create or replace function public.review_leave_request(
  p_request_id uuid,
  p_approve boolean,
  p_decision_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin public.admins%rowtype;
  v_request public.leave_requests%rowtype;
  v_before jsonb;
  v_after jsonb;
  v_note text := trim(coalesce(p_decision_note,''));
begin
  select * into v_admin from public.admins
   where auth_user_id = (select auth.uid()) and active = true;
  if not found then raise exception 'Active administrator authorization required.'; end if;

  select * into v_request from public.leave_requests
   where id=p_request_id for update;
  if not found then raise exception 'Permission request not found.'; end if;
  if v_request.status <> 'pending' then raise exception 'This request has already been reviewed.'; end if;

  v_before := to_jsonb(v_request);
  update public.leave_requests
     set status = case when p_approve then 'approved' else 'rejected' end,
         reviewed_by_admin_id = v_admin.id,
         reviewed_at = now(),
         decision_note = nullif(v_note,''),
         updated_at = now()
   where id=p_request_id
   returning * into v_request;
  v_after := to_jsonb(v_request);

  insert into private.leave_request_audit(
    leave_request_id,actor_admin_id,action,reason,before_data,after_data
  ) values(
    p_request_id,v_admin.id,case when p_approve then 'approved' else 'rejected' end,
    coalesce(nullif(v_note,''),case when p_approve then 'Approved by administrator' else 'Rejected by administrator' end),
    v_before,v_after
  );

  if p_approve then
    update public.attendance a
       set status = 'excused', updated_at = now()
     where a.intern_id = v_request.intern_id
       and a.attendance_date between v_request.start_date and v_request.end_date
       and (cardinality(v_request.session_ids) = 0 or a.session_id = any(v_request.session_ids))
       and a.status = 'absent'
       and a.checked_in_at is null
       and a.checked_out_at is null;
  end if;
end;
$$;
revoke all on function public.review_leave_request(uuid,boolean,text) from public, anon;
grant execute on function public.review_leave_request(uuid,boolean,text) to authenticated;

-- Approved leave is excluded from auto-generated absences. Historical days are
-- still read-only; this function retains the production Cambodia-date guard.
create or replace function private.finalize_attendance_for_date_internal(p_date date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_today date := (now() at time zone 'Asia/Phnom_Penh')::date;
  v_dow integer;
  v_session_end timestamptz;
begin
  if p_date is null or p_date <> v_today then
    return;
  end if;

  v_dow := extract(dow from p_date)::integer;

  for r in
    select
      a.intern_id,
      a.session_id,
      a.created_at as assignment_created_at,
      i.created_at as intern_created_at,
      s.start_time,
      s.end_time,
      s.grace_minutes
    from public.intern_session_assignments a
    join public.session_schedules s
      on s.session_id = a.session_id
     and s.day_of_week = v_dow
     and s.active = true
    join public.interns i
      on i.id = a.intern_id
     and i.active = true
    where a.active = true
      and not exists (
        select 1 from public.leave_requests lr
        where lr.intern_id = a.intern_id
          and lr.status = 'approved'
          and p_date between lr.start_date and lr.end_date
          and (cardinality(lr.session_ids) = 0 or a.session_id = any(lr.session_ids))
      )
  loop
    v_session_end := (p_date + r.end_time) at time zone 'Asia/Phnom_Penh';

    if now() >= v_session_end
       and r.intern_created_at <= v_session_end
       and r.assignment_created_at <= v_session_end then
      insert into public.attendance(
        intern_id, session_id, attendance_date, status, schedule_snapshot
      )
      values(
        r.intern_id, r.session_id, p_date, 'absent',
        jsonb_build_object(
          'start_time', r.start_time,
          'end_time', r.end_time,
          'grace_minutes', r.grace_minutes,
          'day_of_week', v_dow
        )
      )
      on conflict (intern_id, session_id, attendance_date) do nothing;

      update public.attendance
         set status = 'incomplete', updated_at = now()
       where intern_id = r.intern_id
         and session_id = r.session_id
         and attendance_date = p_date
         and checked_in_at is not null
         and checked_out_at is null
         and status in ('present','late');
    end if;
  end loop;
end;
$$;
revoke all on function private.finalize_attendance_for_date_internal(date) from public, anon, authenticated;

commit;
