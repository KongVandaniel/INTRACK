-- Prevent historical page views or stale clients from generating attendance.
-- Automatic finalization is only permitted for Cambodia-local today.
-- Also avoid marking interns absent for a session that ended before they or
-- their session assignment were created.

create table private.attendance_cleanup_archive (
  attendance_id uuid primary key,
  record_data jsonb not null,
  cleanup_reason text not null,
  archived_at timestamptz not null default now()
);

alter table private.attendance_cleanup_archive enable row level security;
revoke all on table private.attendance_cleanup_archive from public, anon, authenticated;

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
  -- Historical/future finalization must never infer eligibility from today's
  -- active intern and assignment lists. Historical attendance is read-only.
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
  loop
    -- Interpret the configured end time in the app's Cambodia timezone.
    v_session_end := (p_date + r.end_time) at time zone 'Asia/Phnom_Penh';

    -- Don't create an absence for a session that ended before this intern or
    -- this assignment existed. The timestamp is compared in absolute time.
    if now() >= v_session_end
       and r.intern_created_at <= v_session_end
       and r.assignment_created_at <= v_session_end then
      insert into public.attendance(
        intern_id,
        session_id,
        attendance_date,
        status,
        schedule_snapshot
      )
      values (
        r.intern_id,
        r.session_id,
        p_date,
        'absent',
        jsonb_build_object(
          'start_time', r.start_time,
          'end_time', r.end_time,
          'grace_minutes', r.grace_minutes,
          'day_of_week', v_dow
        )
      )
      on conflict (intern_id, session_id, attendance_date) do nothing;

      update public.attendance
      set status = 'incomplete',
          updated_at = now()
      where intern_id = r.intern_id
        and session_id = r.session_id
        and attendance_date = p_date
        and checked_in_at is not null
        and checked_out_at is null
        and status in ('present', 'late');
    end if;
  end loop;
end;
$$;

revoke all on function private.finalize_attendance_for_date_internal(date)
  from public, anon, authenticated;
