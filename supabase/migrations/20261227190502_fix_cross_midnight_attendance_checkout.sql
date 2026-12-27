-- Fix checkout for late-night sessions and the after-midnight grace period.
-- Check-in remains tied to the current Cambodia-local date. Checkout locates the
-- still-open attendance record from today or yesterday and evaluates the deadline
-- using that record's saved schedule snapshot (not the current schedule).

create or replace function private.record_attendance_action_internal(
  p_intern_id uuid,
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
  v_now timestamptz := now();
  v_local timestamp := now() at time zone 'Asia/Phnom_Penh';
  v_time time := (now() at time zone 'Asia/Phnom_Penh')::time;
  v_date date := (now() at time zone 'Asia/Phnom_Penh')::date;
  v_dow integer := extract(dow from (now() at time zone 'Asia/Phnom_Penh'))::integer;
  v_schedule public.session_schedules%rowtype;
  v_location public.office_locations%rowtype;
  v_attendance public.attendance%rowtype;
  v_distance double precision;
  v_status text;
  v_recorded_at timestamptz;
  v_checkout_deadline timestamp;
begin
  if p_action not in ('check_in','check_out') then
    raise exception 'Invalid attendance action.';
  end if;

  if p_accuracy is null or p_accuracy < 0 or p_accuracy > 100 then
    raise exception 'Your GPS reading is not accurate enough. Please retry outdoors.';
  end if;

  if p_latitude is null or p_longitude is null
     or p_latitude not between -90 and 90
     or p_longitude not between -180 and 180 then
    raise exception 'Invalid location coordinates.';
  end if;

  select * into v_location
  from public.office_locations
  where active = true
  order by created_at desc
  limit 1;

  if not found then
    raise exception 'The office location has not been configured. Contact the administrator.';
  end if;

  v_distance := 6371000 * 2 * asin(sqrt(
    power(sin(radians(p_latitude - v_location.latitude) / 2), 2) +
    cos(radians(v_location.latitude)) * cos(radians(p_latitude)) *
    power(sin(radians(p_longitude - v_location.longitude) / 2), 2)
  ));

  if v_distance > v_location.radius_meters then
    raise exception 'You are outside the permitted 1 km attendance area.';
  end if;

  if not exists (
    select 1 from public.interns
    where id = p_intern_id and active = true
  ) then
    raise exception 'This intern is not active.';
  end if;

  if not exists (
    select 1 from public.sessions
    where id = p_session_id and active = true
  ) then
    raise exception 'This session is not active.';
  end if;

  if not exists (
    select 1 from public.intern_session_assignments
    where intern_id = p_intern_id
      and session_id = p_session_id
      and active = true
  ) then
    raise exception 'You are not assigned to this session.';
  end if;

  -- Use one lock per intern/session so a check-in and an after-midnight
  -- checkout cannot race each other across two different calendar dates.
  perform pg_advisory_xact_lock(
    hashtext(p_intern_id::text || ':' || p_session_id::text)
  );

  if p_action = 'check_in' then
    select * into v_attendance
    from public.attendance
    where intern_id = p_intern_id
      and session_id = p_session_id
      and attendance_date = v_date
    for update;

    if found then
      raise exception 'Attendance has already been recorded for this session.';
    end if;

    select * into v_schedule
    from public.session_schedules
    where session_id = p_session_id
      and day_of_week = v_dow
      and active = true;

    if not found then
      raise exception 'This session is not scheduled today.';
    end if;

    if v_time < (v_schedule.start_time - interval '60 minutes') then
      raise exception 'Check-in is not open yet for this session.';
    end if;

    if v_time > v_schedule.end_time then
      raise exception 'The session has ended. Check-in is closed.';
    end if;

    v_status := case
      when v_time > (v_schedule.start_time + make_interval(mins => v_schedule.grace_minutes))
        then 'late'
      else 'present'
    end;

    insert into public.attendance(
      intern_id, session_id, attendance_date, checked_in_at, status,
      check_in_latitude, check_in_longitude, check_in_accuracy, schedule_snapshot
    )
    values (
      p_intern_id, p_session_id, v_date, v_now, v_status,
      p_latitude, p_longitude, p_accuracy,
      jsonb_build_object(
        'start_time', v_schedule.start_time,
        'end_time', v_schedule.end_time,
        'grace_minutes', v_schedule.grace_minutes,
        'day_of_week', v_dow
      )
    )
    returning * into v_attendance;

    v_recorded_at := v_attendance.checked_in_at;
  else
    -- A Night check-in belongs to the day it started, even when checkout
    -- happens after midnight. Only today/yesterday can still be in the
    -- configured four-hour post-session checkout window.
    select * into v_attendance
    from public.attendance
    where intern_id = p_intern_id
      and session_id = p_session_id
      and attendance_date between (v_date - 1) and v_date
      and checked_in_at is not null
      and checked_out_at is null
    order by attendance_date desc
    limit 1
    for update;

    if not found then
      raise exception 'No open check-in was found for this session. Please check in first.';
    end if;

    if v_attendance.schedule_snapshot->>'end_time' is null then
      raise exception 'The saved session schedule is unavailable. Contact the administrator.';
    end if;

    -- date + time produces a Cambodia-local timestamp. This avoids the old
    -- time-only comparison where 22:00 + 4 hours wrapped around to 02:00
    -- and was incorrectly compared with the same day's clock time.
    v_checkout_deadline :=
      v_attendance.attendance_date
      + (v_attendance.schedule_snapshot->>'end_time')::time
      + interval '4 hours';

    if v_local > v_checkout_deadline then
      raise exception 'The checkout window has closed. Contact the administrator.';
    end if;

    if v_now <= v_attendance.checked_in_at then
      raise exception 'Checkout time must be after check-in.';
    end if;

    update public.attendance
    set checked_out_at = v_now,
        status = case when status = 'late' then 'late' else 'completed' end,
        check_out_latitude = p_latitude,
        check_out_longitude = p_longitude,
        check_out_accuracy = p_accuracy,
        updated_at = v_now
    where id = v_attendance.id
    returning * into v_attendance;

    v_recorded_at := v_attendance.checked_out_at;
  end if;

  return jsonb_build_object(
    'attendanceId', v_attendance.id,
    'status', v_attendance.status,
    'recordedAt', v_recorded_at,
    'action', p_action
  );
end;
$$;

revoke all on function private.record_attendance_action_internal(
  uuid, uuid, text, double precision, double precision, double precision
) from public, anon, authenticated;

grant execute on function private.record_attendance_action_internal(
  uuid, uuid, text, double precision, double precision, double precision
) to anon;
