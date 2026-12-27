-- Add covering indexes for foreign keys identified by Supabase's database linter.
CREATE INDEX IF NOT EXISTS idx_admin_invitations_invited_by
  ON public.admin_invitations (invited_by);

CREATE INDEX IF NOT EXISTS idx_attendance_session_id
  ON public.attendance (session_id);

CREATE INDEX IF NOT EXISTS idx_attendance_audit_admin_id
  ON public.attendance_audit (admin_id);

CREATE INDEX IF NOT EXISTS idx_attendance_audit_attendance_id
  ON public.attendance_audit (attendance_id);

CREATE INDEX IF NOT EXISTS idx_interns_created_by
  ON public.interns (created_by);
