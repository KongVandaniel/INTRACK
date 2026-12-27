-- Defense in depth: RLS is not a replacement for database grants.
revoke all privileges on all tables in schema public from public, anon;
revoke all privileges on all sequences in schema public from public, anon;
revoke all privileges on all functions in schema public from public, anon, authenticated;

-- Admin application reads the same protected rows it manages. Attendance
-- mutations go through audited SECURITY DEFINER functions, never direct writes.
grant select on public.admins to authenticated;
grant select, insert, update, delete on public.interns, public.sessions,
  public.session_schedules, public.intern_session_assignments, public.office_locations
  to authenticated;
grant select on public.attendance, public.attendance_audit to authenticated;

grant execute on function public.is_active_admin() to authenticated;
grant execute on function public.claim_first_admin(text) to authenticated;
grant execute on function public.finalize_attendance_for_date(date) to authenticated;
grant execute on function public.admin_correct_attendance(uuid,text,timestamptz,timestamptz,text) to authenticated;
grant execute on function public.set_office_location(text,double precision,double precision) to authenticated;
grant execute on function public.get_attendance_bootstrap() to anon;
grant execute on function public.get_attendance_roster(uuid,double precision,double precision,double precision) to anon;
grant execute on function public.record_attendance_action(uuid,uuid,text,double precision,double precision,double precision) to anon;
