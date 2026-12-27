# INTRACK — Intern Attendance Management

A responsive web-based intern attendance system built with Next.js, TypeScript and Supabase. Interns use a minimal attendance-only portal; the single administrator uses a protected management workspace.

## Current implementation

- Admin-only dashboard protected by Supabase Auth plus an explicit `admins` allowlist.
- Public intern attendance portal at `/attendance` (no intern dashboard or account); active intern names are returned only after a location-validated roster request for a selected session.
- Morning, Afternoon and Night sessions seeded in the database.
- Admin-managed intern registration and permanent session assignments (up to 20 active interns).
- Admin-configurable schedules for each day of the week, including grace periods.
- Browser geolocation checks and server-side distance validation against the office location (1,000 m radius).
- Server-generated timestamps, unique attendance constraint and check-in/check-out state validation.
- Monthly attendance calendar, date-filtered daily records, attendance status views and CSV export.
- Admin corrections through an atomic database function that records before/after data and a required reason.
- Printable QR code page at `/admin/qr-code`.
- Cambodia timezone (`Asia/Phnom_Penh`).

## Stack

- Next.js App Router + TypeScript
- Supabase PostgreSQL + Supabase Auth
- Tailwind CSS v4 (with a small custom design system)
- Vercel hosting
- GitHub source repository

## 1. Requirements

- Node.js 20.9 or later
- A Supabase project
- A GitHub account/repository
- A Vercel account for deployment

## 2. Supabase project and database

The INTRACK Supabase project has been provisioned in the Singapore region. Apply the five SQL migrations in order:

1. `supabase/migrations/20261227162706_initial_intrack_schema.sql` — tables, seed sessions, geofence enforcement, attendance RPCs, audit history and row-level security.
2. `supabase/migrations/20261227163041_one_time_first_admin_bootstrap.sql` — one-time, email-restricted administrator claim.
3. `supabase/migrations/20261227163334_move_privileged_rpcs_to_private_schema.sql` — moves privileged function bodies into the non-exposed `private` schema and exposes only narrow invoker wrappers.
4. `supabase/migrations/20261227163711_schedule_attendance_finalization.sql` — finalizes absent/incomplete attendance automatically every 10 minutes.
5. `supabase/migrations/20261227164100_revoke_public_table_access.sql` — removes direct table/function grants from public visitors and retains only the intended application grants.

The deployed application uses the Supabase publishable key only. It does not need a service-role key. Admin pages use the signed-in Supabase Auth session and RLS; intern attendance uses narrowly scoped database functions which independently validate GPS distance, assignment, schedule and action state.

## 3. First-time administrator setup

Open `/admin/setup` and register using the administrator email configured for this installation. Choose a strong password (at least 12 characters). If Supabase requires email confirmation, verify the inbox, sign in at `/admin/login`, then return to `/admin/setup` and complete the one-time claim. Only the configured email can claim the single administrator slot; the bootstrap token is stored as a server-only Vercel secret and its hash is stored in the private database schema.

After sign-in, open **Office location** while physically at the office and capture the location using the administrator device. Then configure each session schedule, add interns and assign their sessions, and print the QR code.

## 4. Run locally

```bash
cp .env.example .env.local
```

Fill `.env.local` with:

```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_SUPABASE_PUBLISHABLE_KEY
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

Run `npm install` and `npm run dev`, then open `http://localhost:3000/attendance`. The local developer does not need the one-time setup token unless they are reproducing the first-admin claim in a separate database.

## 5. Deploy

The Vercel project is configured for Next.js 15.5.31, Node.js 22 and Singapore serverless functions. Its Supabase URL, publishable key, administrator email and private setup token are stored as Vercel environment variables. A deployment must be rebuilt after environment-variable changes. Set Supabase Auth's Site URL and allowed redirect URL to the live HTTPS domain before completing administrator email confirmation.

## 6. Important behavior and limitations

- The QR link and landing page can be opened from anywhere. Attendance actions are allowed only after the browser obtains a location fix that is within the configured 1 km radius; the database RPC independently calculates the distance again.
- GPS is not proof of identity. A user with a GPS-spoofing tool may be able to falsify coordinates. Name-only selection is intentionally simple but does not prevent one intern from selecting another intern's name. This is a known accepted trade-off for the first version.
- The selected intern/session is kept in browser local storage until checkout so an intern can close and reopen the page without selecting their name again; it is cleared after successful checkout. The browser must grant location permission. Readings with accuracy worse than 100 m are rejected and the intern is asked to retry.
- The system does not continuously track people. It requests location only when the intern explicitly verifies location for attendance.
- The public bootstrap endpoint exposes session times and office geofence coordinates, not the intern roster. The roster endpoint returns only the selected session's assigned names after a location check. Attendance writes are validated again server-side.
- Absence and incomplete statuses are finalized by a Supabase Cron job every 10 minutes, independently of whether someone opens the app.
- CSV export currently loads the latest 1,000 records. This can be extended to date ranges and Excel XLSX export.
- The admin calendar uses a month grid with selectable dates and links to each day’s attendance records.
- Browser GPS is a proximity control, not identity proof. Mock-location spoofing and name selection by another person remain possible in this deliberately account-free intern flow. Test the full acceptance checklist before relying on the system for payroll or compliance decisions.

## 7. Acceptance test checklist

- [ ] Unauthenticated visitor cannot access any `/admin/*` protected page.
- [ ] Authenticated non-admin account is denied admin access.
- [ ] Admin can create, deactivate and reactivate interns.
- [ ] Admin can assign multiple sessions to one intern.
- [ ] Intern only sees sessions they are assigned to today.
- [ ] Intern cannot check in outside the 1 km geofence.
- [ ] Intern cannot check in with poor GPS accuracy.
- [ ] Duplicate check-in is rejected by the database.
- [ ] Checkout cannot happen before check-in or more than once.
- [ ] Checkout is also geofence-validated.
- [ ] Late status uses the schedule snapshot and grace period.
- [ ] Missing checkout is flagged incomplete after the session end.
- [ ] No check-in is marked absent after the session end.
- [ ] Admin correction requires a reason and creates an audit row.
- [ ] Audit rows cannot be updated or deleted by normal app operations.
- [ ] QR code opens `/attendance` on a phone.
- [ ] CSV export opens correctly in Excel.
