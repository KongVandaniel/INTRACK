-- Keep Sunday as a non-working day for INTRACK attendance.
-- PostgreSQL EXTRACT(DOW): 0 = Sunday.
UPDATE public.session_schedules
SET active = false
WHERE day_of_week = 0
  AND active = true;
