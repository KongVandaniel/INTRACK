-- Finalize absent and incomplete attendance even when nobody opens the app.
create extension if not exists pg_cron;

select cron.schedule(
  'intrack-finalize-attendance',
  '*/10 * * * *',
  $$select private.finalize_attendance_for_date_internal((now() at time zone 'Asia/Phnom_Penh')::date);$$
);
