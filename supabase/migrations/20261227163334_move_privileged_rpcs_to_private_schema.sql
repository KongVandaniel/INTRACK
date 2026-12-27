-- Keep SECURITY DEFINER implementations outside the exposed Data API schema.
-- Public RPCs below are narrow SECURITY INVOKER wrappers with explicit grants.
create schema if not exists private;
grant usage on schema private to anon, authenticated;

-- Move the privileged implementations while preserving their bodies and OIDs.
alter function public.is_active_admin() set schema private;
alter function private.is_active_admin() rename to is_active_admin_internal;

alter function public.finalize_attendance_for_date_internal(date) set schema private;
alter function public.finalize_attendance_for_date(date) set schema private;

alter function public.get_attendance_bootstrap() set schema private;
alter function private.get_attendance_bootstrap() rename to get_attendance_bootstrap_internal;

alter function public.get_attendance_roster(uuid,double precision,double precision,double precision) set schema private;
alter function private.get_attendance_roster(uuid,double precision,double precision,double precision) rename to get_attendance_roster_internal;

alter function public.record_attendance_action(uuid,uuid,text,double precision,double precision,double precision) set schema private;
alter function private.record_attendance_action(uuid,uuid,text,double precision,double precision,double precision) rename to record_attendance_action_internal;

alter function public.set_office_location(text,double precision,double precision) set schema private;
alter function private.set_office_location(text,double precision,double precision) rename to set_office_location_internal;

alter function public.admin_correct_attendance(uuid,text,timestamptz,timestamptz,text) set schema private;
alter function private.admin_correct_attendance(uuid,text,timestamptz,timestamptz,text) rename to admin_correct_attendance_internal;

-- Audit immutability remains enforced by the same trigger after moving its function.
alter function public.prevent_attendance_audit_mutation() set schema private;

-- Private implementation grants. RLS policies use the admin predicate; other
-- helpers are callable only through the public RPC wrappers below or by cron.
revoke all on function private.is_active_admin_internal() from public, anon, authenticated;
revoke all on function private.finalize_attendance_for_date_internal(date) from public, anon, authenticated;
revoke all on function private.finalize_attendance_for_date(date) from public, anon, authenticated;
revoke all on function private.get_attendance_bootstrap_internal() from public, anon, authenticated;
revoke all on function private.get_attendance_roster_internal(uuid,double precision,double precision,double precision) from public, anon, authenticated;
revoke all on function private.record_attendance_action_internal(uuid,uuid,text,double precision,double precision,double precision) from public, anon, authenticated;
revoke all on function private.set_office_location_internal(text,double precision,double precision) from public, anon, authenticated;
revoke all on function private.admin_correct_attendance_internal(uuid,text,timestamptz,timestamptz,text) from public, anon, authenticated;
revoke all on function private.prevent_attendance_audit_mutation() from public, anon, authenticated;

 grant execute on function private.is_active_admin_internal() to authenticated;
 grant execute on function private.finalize_attendance_for_date(date) to authenticated;
 grant execute on function private.get_attendance_bootstrap_internal() to anon;
 grant execute on function private.get_attendance_roster_internal(uuid,double precision,double precision,double precision) to anon;
 grant execute on function private.record_attendance_action_internal(uuid,uuid,text,double precision,double precision,double precision) to anon;
 grant execute on function private.set_office_location_internal(text,double precision,double precision) to authenticated;
 grant execute on function private.admin_correct_attendance_internal(uuid,text,timestamptz,timestamptz,text) to authenticated;

-- Safe invoker wrappers are the only RPCs exposed through public schema.
create or replace function public.is_active_admin()
returns boolean language sql stable security invoker set search_path = ''
as $$ select private.is_active_admin_internal(); $$;

create or replace function public.finalize_attendance_for_date(
  p_date date default (now() at time zone 'Asia/Phnom_Penh')::date
) returns void language sql security invoker set search_path = ''
as $$ select private.finalize_attendance_for_date(p_date); $$;

create or replace function public.get_attendance_bootstrap()
returns jsonb language sql security invoker set search_path = ''
as $$ select private.get_attendance_bootstrap_internal(); $$;

create or replace function public.get_attendance_roster(
  p_session_id uuid, p_latitude double precision, p_longitude double precision, p_accuracy double precision
) returns jsonb language sql security invoker set search_path = ''
as $$ select private.get_attendance_roster_internal(p_session_id,p_latitude,p_longitude,p_accuracy); $$;

create or replace function public.record_attendance_action(
  p_intern_id uuid, p_session_id uuid, p_action text,
  p_latitude double precision, p_longitude double precision, p_accuracy double precision
) returns jsonb language sql security invoker set search_path = ''
as $$ select private.record_attendance_action_internal(p_intern_id,p_session_id,p_action,p_latitude,p_longitude,p_accuracy); $$;

create or replace function public.set_office_location(
  p_location_name text, p_latitude double precision, p_longitude double precision
) returns void language sql security invoker set search_path = ''
as $$ select private.set_office_location_internal(p_location_name,p_latitude,p_longitude); $$;

create or replace function public.admin_correct_attendance(
  p_attendance_id uuid, p_reason text, p_checked_in_at timestamptz,
  p_checked_out_at timestamptz, p_status text
) returns void language sql security invoker set search_path = ''
as $$ select private.admin_correct_attendance_internal(p_attendance_id,p_reason,p_checked_in_at,p_checked_out_at,p_status); $$;

-- Revoke default PUBLIC execution; migration 0005 grants each RPC narrowly.
revoke all on function public.is_active_admin() from public, anon, authenticated;
revoke all on function public.finalize_attendance_for_date(date) from public, anon, authenticated;
revoke all on function public.get_attendance_bootstrap() from public, anon, authenticated;
revoke all on function public.get_attendance_roster(uuid,double precision,double precision,double precision) from public, anon, authenticated;
revoke all on function public.record_attendance_action(uuid,uuid,text,double precision,double precision,double precision) from public, anon, authenticated;
revoke all on function public.set_office_location(text,double precision,double precision) from public, anon, authenticated;
revoke all on function public.admin_correct_attendance(uuid,text,timestamptz,timestamptz,text) from public, anon, authenticated;
