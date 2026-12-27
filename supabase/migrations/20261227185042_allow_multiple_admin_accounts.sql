-- Remove the legacy one-row-only index from the original bootstrap schema.
-- Multiple administrators are allowed; the partial unique owner index still
-- enforces that the installation has at most one Owner.
drop index if exists public.admins_single_account;
