-- INTRACK initial schema. Apply through Supabase migrations.
create extension if not exists pgcrypto;

create table public.admins (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null unique references auth.users(id) on delete cascade,
  email text not null unique,
  display_name text not null default 'Administrator',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.interns (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  intern_code text unique,
  active boolean not null default true,
  created_by uuid references public.admins(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  code text not null unique,
  sort_order integer not null default 0,
  active boolean not null default true
);

create table public.session_schedules (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  start_time time not null,
  end_time time not null,
  grace_minutes integer not null default 10 check (grace_minutes between 0 and 120),
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  constraint session_schedule_unique unique(session_id, day_of_week),
  constraint schedule_time_order check (end_time > start_time)
);

create table public.intern_session_assignments (
  id uuid primary key default gen_random_uuid(),
  intern_id uuid not null references public.interns(id) on delete cascade,
  session_id uuid not null references public.sessions(id) on delete cascade,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint intern_session_unique unique(intern_id, session_id)
);

create table public.office_locations (
  id uuid primary key default gen_random_uuid(),
  location_name text not null default 'Main Office',
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  radius_meters integer not null default 1000 check (radius_meters between 100 and 1000),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  intern_id uuid not null references public.interns(id),
  session_id uuid not null references public.sessions(id),
  attendance_date date not null,
  checked_in_at timestamptz,
  checked_out_at timestamptz,
  status text not null check (status in ('present','late','absent','incomplete','completed','excused')),
  check_in_latitude double precision,
  check_in_longitude double precision,
  check_in_accuracy double precision,
  check_out_latitude double precision,
  check_out_longitude double precision,
  check_out_accuracy double precision,
  schedule_snapshot jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint attendance_once_per_session unique(intern_id, session_id, attendance_date)
);

create table public.attendance_audit (
  id uuid primary key default gen_random_uuid(),
  attendance_id uuid not null references public.attendance(id) on delete restrict,
  admin_id uuid not null references public.admins(id),
  action text not null,
  reason text not null,
  before_data jsonb not null,
  after_data jsonb not null,
  created_at timestamptz not null default now()
);

create index attendance_date_idx on public.attendance(attendance_date desc);
create index attendance_intern_idx on public.attendance(intern_id, attendance_date desc);
create index assignments_session_idx on public.intern_session_assignments(session_id, active);
create unique index office_location_one_active on public.office_locations(active) where active = true;
create unique index admins_single_account on public.admins ((true));

insert into public.sessions(name, code, sort_order) values
  ('Morning','MORNING',1), ('Afternoon','AFTERNOON',2), ('Night','NIGHT',3);

-- RLS + authorization helper. All application tables remain private by default.
create or replace function public.is_active_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admins a
    where a.auth_user_id = (select auth.uid()) and a.active = true
  );
$$;
revoke all on function public.is_active_admin() from public, anon;
grant execute on function public.is_active_admin() to authenticated;

alter table public.admins enable row level security;
alter table public.interns enable row level security;
alter table public.sessions enable row level security;
alter table public.session_schedules enable row level security;
alter table public.intern_session_assignments enable row level security;
alter table public.office_locations enable row level security;
alter table public.attendance enable row level security;
alter table public.attendance_audit enable row level security;

create policy admins_read_self on public.admins for select to authenticated using (auth_user_id = (select auth.uid()));
create policy interns_admin_all on public.interns for all to authenticated using (public.is_active_admin()) with check (public.is_active_admin());
create policy sessions_admin_all on public.sessions for all to authenticated using (public.is_active_admin()) with check (public.is_active_admin());
create policy schedules_admin_all on public.session_schedules for all to authenticated using (public.is_active_admin()) with check (public.is_active_admin());
create policy assignments_admin_all on public.intern_session_assignments for all to authenticated using (public.is_active_admin()) with check (public.is_active_admin());
create policy locations_admin_all on public.office_locations for all to authenticated using (public.is_active_admin()) with check (public.is_active_admin());
create policy attendance_admin_read on public.attendance for select to authenticated using (public.is_active_admin());
create policy audit_admin_read on public.attendance_audit for select to authenticated using (public.is_active_admin());

grant select on public.admins to authenticated;
grant select, insert, update, delete on public.interns, public.sessions, public.session_schedules, public.intern_session_assignments, public.office_locations to authenticated;
grant select on public.attendance to authenticated;
grant select on public.attendance_audit to authenticated;

-- Finalize absent/incomplete records. Admin-only at the API boundary; the public
-- bootstrap function invokes it internally so interns cannot call it directly.
create or replace function public.finalize_attendance_for_date_internal(p_date date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_now_local timestamp := now() at time zone 'Asia/Phnom_Penh';
  v_dow integer := extract(dow from p_date)::integer;
begin
  for r in
    select a.intern_id, a.session_id, s.start_time, s.end_time, s.grace_minutes
    from public.intern_session_assignments a
    join public.session_schedules s on s.session_id = a.session_id and s.day_of_week = v_dow and s.active = true
    join public.interns i on i.id = a.intern_id and i.active = true
    where a.active = true
  loop
    if p_date < v_now_local::date or (p_date = v_now_local::date and v_now_local >= (p_date + r.end_time)) then
      insert into public.attendance(intern_id, session_id, attendance_date, status, schedule_snapshot)
      values(r.intern_id, r.session_id, p_date, 'absent', jsonb_build_object('start_time',r.start_time,'end_time',r.end_time,'grace_minutes',r.grace_minutes,'day_of_week',v_dow))
      on conflict(intern_id, session_id, attendance_date) do nothing;
      update public.attendance
        set status = 'incomplete', updated_at = now()
        where intern_id = r.intern_id and session_id = r.session_id and attendance_date = p_date
          and checked_in_at is not null and checked_out_at is null and status in ('present','late');
    end if;
  end loop;
end;
$$;
revoke all on function public.finalize_attendance_for_date_internal(date) from public, anon, authenticated;

create or replace function public.finalize_attendance_for_date(p_date date default (now() at time zone 'Asia/Phnom_Penh')::date)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_active_admin() then raise exception 'Administrator authorization required.'; end if;
  perform public.finalize_attendance_for_date_internal(p_date);
end;
$$;
revoke all on function public.finalize_attendance_for_date(date) from public, anon;
grant execute on function public.finalize_attendance_for_date(date) to authenticated;

-- Safe, narrow public bootstrap: gives the intern UI only today's session choices
-- and the office point needed for local geofence feedback (not the intern roster).
create or replace function public.get_attendance_bootstrap()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_date date := (now() at time zone 'Asia/Phnom_Penh')::date;
  v_dow integer := extract(dow from (now() at time zone 'Asia/Phnom_Penh'))::integer;
  v_location public.office_locations%rowtype;
  v_sessions jsonb;
begin
  perform public.finalize_attendance_for_date_internal(v_date);
  select * into v_location from public.office_locations where active = true order by created_at desc limit 1;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', s.id, 'name', s.name, 'code', s.code,
    'startTime', to_char(sc.start_time, 'HH24:MI'),
    'endTime', to_char(sc.end_time, 'HH24:MI'),
    'graceMinutes', sc.grace_minutes
  ) order by s.sort_order), '[]'::jsonb)
  into v_sessions
  from public.session_schedules sc
  join public.sessions s on s.id = sc.session_id and s.active = true
  where sc.day_of_week = v_dow and sc.active = true;
  return jsonb_build_object(
    'date', v_date, 'timezone', 'Asia/Phnom_Penh',
    'location', case when v_location.id is null then null else jsonb_build_object(
      'location_name', v_location.location_name, 'latitude', v_location.latitude,
      'longitude', v_location.longitude, 'radius_meters', v_location.radius_meters
    ) end,
    'sessions', v_sessions
  );
end;
$$;
revoke all on function public.get_attendance_bootstrap() from public, authenticated;
grant execute on function public.get_attendance_bootstrap() to anon;

-- Public roster is released only after server-side radius, accuracy, date,
-- schedule and session validation. Only assigned active names are returned.
create or replace function public.get_attendance_roster(
  p_session_id uuid, p_latitude double precision, p_longitude double precision, p_accuracy double precision
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_location public.office_locations%rowtype;
  v_distance double precision;
  v_date date := (now() at time zone 'Asia/Phnom_Penh')::date;
  v_dow integer := extract(dow from (now() at time zone 'Asia/Phnom_Penh'))::integer;
  v_result jsonb;
begin
  if p_accuracy is null or p_accuracy < 0 or p_accuracy > 100 then raise exception 'GPS accuracy is too low. Please retry outdoors.'; end if;
  if p_latitude is null or p_longitude is null or p_latitude not between -90 and 90 or p_longitude not between -180 and 180 then raise exception 'Invalid location coordinates.'; end if;
  select * into v_location from public.office_locations where active = true limit 1;
  if not found then raise exception 'Office location has not been configured.'; end if;
  v_distance := 6371000 * 2 * asin(sqrt(
    power(sin(radians(p_latitude - v_location.latitude) / 2), 2) +
    cos(radians(v_location.latitude)) * cos(radians(p_latitude)) *
    power(sin(radians(p_longitude - v_location.longitude) / 2), 2)
  ));
  if v_distance > v_location.radius_meters then raise exception 'You are outside the permitted 1 km attendance area.'; end if;
  if not exists (
    select 1 from public.session_schedules sc join public.sessions s on s.id = sc.session_id and s.active = true
    where sc.session_id = p_session_id and sc.day_of_week = v_dow and sc.active = true
  ) then raise exception 'This session is not scheduled today.'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'name', i.full_name) order by i.full_name), '[]'::jsonb)
    into v_result
  from public.intern_session_assignments a
  join public.interns i on i.id = a.intern_id and i.active = true
  where a.session_id = p_session_id and a.active = true;
  return v_result;
end;
$$;
revoke all on function public.get_attendance_roster(uuid,double precision,double precision,double precision) from public, authenticated;
grant execute on function public.get_attendance_roster(uuid,double precision,double precision,double precision) to anon;

-- One atomic action per intern/session/day. Server timestamps are authoritative.
create or replace function public.record_attendance_action(
  p_intern_id uuid, p_session_id uuid, p_action text,
  p_latitude double precision, p_longitude double precision, p_accuracy double precision
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_local timestamp := now() at time zone 'Asia/Phnom_Penh';
  v_date date := (now() at time zone 'Asia/Phnom_Penh')::date;
  v_dow integer := extract(dow from (now() at time zone 'Asia/Phnom_Penh'))::integer;
  v_time time := (now() at time zone 'Asia/Phnom_Penh')::time;
  v_schedule public.session_schedules%rowtype;
  v_location public.office_locations%rowtype;
  v_attendance public.attendance%rowtype;
  v_distance double precision;
  v_status text;
  v_recorded_at timestamptz;
begin
  if p_action not in ('check_in','check_out') then raise exception 'Invalid attendance action.'; end if;
  if p_accuracy is null or p_accuracy < 0 or p_accuracy > 100 then raise exception 'Your GPS reading is not accurate enough. Please retry outdoors.'; end if;
  if p_latitude is null or p_longitude is null or p_latitude not between -90 and 90 or p_longitude not between -180 and 180 then raise exception 'Invalid location coordinates.'; end if;
  select * into v_location from public.office_locations where active = true limit 1;
  if not found then raise exception 'The office location has not been configured. Contact the administrator.'; end if;
  v_distance := 6371000 * 2 * asin(sqrt(
    power(sin(radians(p_latitude - v_location.latitude) / 2), 2) +
    cos(radians(v_location.latitude)) * cos(radians(p_latitude)) *
    power(sin(radians(p_longitude - v_location.longitude) / 2), 2)
  ));
  if v_distance > v_location.radius_meters then raise exception 'You are outside the permitted 1 km attendance area.'; end if;
  if not exists (select 1 from public.interns where id = p_intern_id and active = true) then raise exception 'This intern is not active.'; end if;
  if not exists (select 1 from public.sessions where id = p_session_id and active = true) then raise exception 'This session is not active.'; end if;
  if not exists (select 1 from public.intern_session_assignments where intern_id = p_intern_id and session_id = p_session_id and active = true) then raise exception 'You are not assigned to this session. Please contact the administrator.'; end if;
  perform pg_advisory_xact_lock(hashtext(p_intern_id::text || ':' || p_session_id::text || ':' || v_date::text));
  select * into v_attendance from public.attendance
    where intern_id = p_intern_id and session_id = p_session_id and attendance_date = v_date for update;
  if p_action = 'check_in' then
    if found then raise exception 'Attendance has already been recorded for this session.'; end if;
    select * into v_schedule from public.session_schedules where session_id = p_session_id and day_of_week = v_dow and active = true;
    if not found then raise exception 'This session is not scheduled today.'; end if;
    if v_time < (v_schedule.start_time - interval '60 minutes') then raise exception 'Check-in is not open yet for this session.'; end if;
    if v_time > v_schedule.end_time then raise exception 'The session has ended. Check-in is closed.'; end if;
    v_status := case when v_time > (v_schedule.start_time + make_interval(mins => v_schedule.grace_minutes)) then 'late' else 'present' end;
    insert into public.attendance(intern_id, session_id, attendance_date, checked_in_at, status,
      check_in_latitude, check_in_longitude, check_in_accuracy, schedule_snapshot)
    values(p_intern_id, p_session_id, v_date, v_now, v_status, p_latitude, p_longitude, p_accuracy,
      jsonb_build_object('start_time',v_schedule.start_time,'end_time',v_schedule.end_time,'grace_minutes',v_schedule.grace_minutes,'day_of_week',v_dow))
    returning * into v_attendance;
    v_recorded_at := v_attendance.checked_in_at;
  else
    if not found or v_attendance.checked_in_at is null then raise exception 'No check-in was found. Please check in first.'; end if;
    if v_attendance.checked_out_at is not null then raise exception 'You have already checked out for this session.'; end if;
    if v_now <= v_attendance.checked_in_at then raise exception 'Checkout time must be after check-in.'; end if;
    if v_time > ((v_attendance.schedule_snapshot->>'end_time')::time + interval '4 hours') then raise exception 'The checkout window has closed. Please contact the administrator.'; end if;
    update public.attendance set checked_out_at = v_now,
      status = case when status = 'late' then 'late' else 'completed' end,
      check_out_latitude = p_latitude, check_out_longitude = p_longitude,
      check_out_accuracy = p_accuracy, updated_at = v_now
    where id = v_attendance.id returning * into v_attendance;
    v_recorded_at := v_attendance.checked_out_at;
  end if;
  return jsonb_build_object('attendanceId',v_attendance.id,'status',v_attendance.status,'recordedAt',v_recorded_at,'action',p_action);
end;
$$;
revoke all on function public.record_attendance_action(uuid,uuid,text,double precision,double precision,double precision) from public, authenticated;
grant execute on function public.record_attendance_action(uuid,uuid,text,double precision,double precision,double precision) to anon;

-- Admin-only office location configuration derives the admin from auth.uid().
create or replace function public.set_office_location(p_location_name text, p_latitude double precision, p_longitude double precision)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_active_admin() then raise exception 'Administrator authorization required.'; end if;
  if p_latitude is null or p_longitude is null or p_latitude not between -90 and 90 or p_longitude not between -180 and 180 then
    raise exception 'Valid office coordinates are required.';
  end if;
  update public.office_locations set active = false where active = true;
  insert into public.office_locations(location_name, latitude, longitude, radius_meters, active)
  values(coalesce(nullif(trim(p_location_name), ''), 'Main Office'), p_latitude, p_longitude, 1000, true);
end;
$$;
revoke all on function public.set_office_location(text,double precision,double precision) from public, anon;
grant execute on function public.set_office_location(text,double precision,double precision) to authenticated;

-- Corrections derive the admin identity from the authenticated session and
-- atomically store before/after snapshots with a mandatory reason.
create or replace function public.admin_correct_attendance(
  p_attendance_id uuid, p_reason text, p_checked_in_at timestamptz,
  p_checked_out_at timestamptz, p_status text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid;
  v_before jsonb;
  v_after jsonb;
  v_row public.attendance%rowtype;
begin
  select a.id into v_admin_id from public.admins a where a.auth_user_id = (select auth.uid()) and a.active = true;
  if v_admin_id is null then raise exception 'Administrator authorization failed.'; end if;
  if length(trim(coalesce(p_reason,''))) < 3 then raise exception 'A correction reason is required.'; end if;
  if p_status not in ('present','late','absent','incomplete','completed','excused') then raise exception 'Invalid attendance status.'; end if;
  if p_checked_in_at is not null and p_checked_out_at is not null and p_checked_out_at <= p_checked_in_at then raise exception 'Checkout must be after check-in.'; end if;
  if p_status in ('present','late','incomplete','completed') and p_checked_in_at is null then raise exception 'This status requires a check-in time.'; end if;
  if p_status = 'completed' and p_checked_out_at is null then raise exception 'Completed attendance requires a checkout time.'; end if;
  select * into v_row from public.attendance where id = p_attendance_id for update;
  if not found then raise exception 'Attendance record not found.'; end if;
  v_before := to_jsonb(v_row);
  update public.attendance set checked_in_at = p_checked_in_at, checked_out_at = p_checked_out_at,
    status = p_status, updated_at = now() where id = p_attendance_id;
  select to_jsonb(a) into v_after from public.attendance a where id = p_attendance_id;
  insert into public.attendance_audit(attendance_id, admin_id, action, reason, before_data, after_data)
  values(p_attendance_id, v_admin_id, 'correction', trim(p_reason), v_before, v_after);
end;
$$;
revoke all on function public.admin_correct_attendance(uuid,text,timestamptz,timestamptz,text) from public, anon;
grant execute on function public.admin_correct_attendance(uuid,text,timestamptz,timestamptz,text) to authenticated;

create or replace function public.prevent_attendance_audit_mutation()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'Attendance audit history is immutable.';
end;
$$;
create trigger attendance_audit_immutable before update or delete on public.attendance_audit
for each row execute function public.prevent_attendance_audit_mutation();
