-- Keep a previously checked-in session selectable for its remaining
-- four-hour checkout window, including overnight into Sunday.
create or replace function private.get_attendance_bootstrap_internal()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_local timestamp := now() at time zone 'Asia/Phnom_Penh';
  v_date date := (now() at time zone 'Asia/Phnom_Penh')::date;
  v_dow integer := extract(dow from (now() at time zone 'Asia/Phnom_Penh'))::integer;
  v_location public.office_locations%rowtype;
  v_sessions jsonb;
begin
  perform private.finalize_attendance_for_date_internal(v_date);

  select * into v_location
  from public.office_locations
  where active = true
  order by created_at desc
  limit 1;

  with today_sessions as (
    select s.id, s.name, s.code, sc.start_time, sc.end_time,
           sc.grace_minutes, s.sort_order
    from public.session_schedules sc
    join public.sessions s on s.id = sc.session_id and s.active = true
    where sc.day_of_week = v_dow and sc.active = true
  ),
  pending_checkouts as (
    select distinct on (s.id)
      s.id,
      s.name,
      s.code,
      (a.schedule_snapshot->>'start_time')::time as start_time,
      (a.schedule_snapshot->>'end_time')::time as end_time,
      coalesce((a.schedule_snapshot->>'grace_minutes')::integer, 10) as grace_minutes,
      s.sort_order
    from public.attendance a
    join public.sessions s on s.id = a.session_id and s.active = true
    where a.attendance_date = (v_date - 1)
      and a.checked_in_at is not null
      and a.checked_out_at is null
      and nullif(a.schedule_snapshot->>'start_time', '') is not null
      and nullif(a.schedule_snapshot->>'end_time', '') is not null
      and v_local <= (
        a.attendance_date
        + (a.schedule_snapshot->>'end_time')::time
        + interval '4 hours'
      )
    order by s.id, a.checked_in_at desc
  ),
  session_options as (
    select
      t.id, t.name, t.code, t.start_time, t.end_time,
      t.grace_minutes, t.sort_order,
      true as scheduled_today,
      exists(select 1 from pending_checkouts p where p.id = t.id)
        as has_pending_checkout
    from today_sessions t

    union all

    select
      p.id, p.name, p.code, p.start_time, p.end_time,
      p.grace_minutes, p.sort_order,
      false as scheduled_today,
      true as has_pending_checkout
    from pending_checkouts p
    where not exists(select 1 from today_sessions t where t.id = p.id)
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', o.id,
        'name', o.name,
        'code', o.code,
        'startTime', to_char(o.start_time, 'HH24:MI'),
        'endTime', to_char(o.end_time, 'HH24:MI'),
        'graceMinutes', o.grace_minutes,
        'scheduledToday', o.scheduled_today,
        'hasPendingCheckout', o.has_pending_checkout
      )
      order by o.sort_order, o.scheduled_today desc
    ),
    '[]'::jsonb
  )
  into v_sessions
  from session_options o;

  return jsonb_build_object(
    'date', v_date,
    'timezone', 'Asia/Phnom_Penh',
    'location', case
      when v_location.id is null then null
      else jsonb_build_object(
        'location_name', v_location.location_name,
        'latitude', v_location.latitude,
        'longitude', v_location.longitude,
        'radius_meters', v_location.radius_meters
      )
    end,
    'sessions', v_sessions
  );
end;
$$;

revoke all on function private.get_attendance_bootstrap_internal() from public, anon, authenticated;
grant execute on function private.get_attendance_bootstrap_internal() to anon;
