-- Retire the legacy anonymous attendance flow.
-- All current attendance actions require an active, Google-linked intern session
-- and go through public.record_my_attendance_action.

begin;

revoke execute on function public.get_attendance_bootstrap()
  from public, anon, authenticated;
revoke execute on function public.get_attendance_roster(uuid,double precision,double precision,double precision)
  from public, anon, authenticated;
revoke execute on function public.record_attendance_action(uuid,uuid,text,double precision,double precision,double precision)
  from public, anon, authenticated;

revoke execute on function private.get_attendance_bootstrap_internal()
  from public, anon, authenticated;
revoke execute on function private.get_attendance_roster_internal(uuid,double precision,double precision,double precision)
  from public, anon, authenticated;
revoke execute on function private.record_attendance_action_internal(uuid,uuid,text,double precision,double precision,double precision)
  from public, anon, authenticated;

commit;
