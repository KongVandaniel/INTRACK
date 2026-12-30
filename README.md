# INTRACK — Intern Attendance & Management

INTRACK is a role-based intern attendance platform for up to 20 active interns. It combines Google sign-in, intern self-service attendance, administrator oversight, office geofencing, analytics and leave approvals.

## Product roles

- **Owner / Administrator:** Manage interns, session assignments, schedules, office location, attendance corrections, leave requests and reports. The Owner additionally manages administrator access and ownership transfer.
- **Intern:** View only their own attendance and assigned sessions, check in/out, review personal history and submit leave requests.
- **Unregistered or inactive account:** Cannot open either workspace or record attendance.

The application role comes from the INTRACK database, never from user-editable Google profile metadata.

## Technology

- Next.js App Router, TypeScript and React
- Supabase Auth and PostgreSQL with Row Level Security
- Google OAuth as the external identity provider
- Vercel hosting and GitHub source control
- Google Maps JavaScript API for the office-location picker
- Cambodia timezone: **Asia/Phnom_Penh**

## Google sign-in

1. Create a Google Cloud project and configure Google Auth Platform as an External app.
2. Create a Web application OAuth client.
3. Add the production and approved preview application origins as authorized JavaScript origins.
4. Add the Supabase Auth callback URL as an authorized redirect URI: `https://oougoylfdtparysqokkt.supabase.co/auth/v1/callback`.
5. In Supabase Dashboard → Authentication → Sign In / Providers → Google, enable Google and enter the Google Client ID and Client Secret.
6. Add approved test-user Gmail addresses in Google Auth Platform while the app is in Testing mode.
7. Set `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED=true` in the Vercel environments that should offer Google sign-in, then redeploy.

Supabase links a verified Google identity to the expected Supabase user when the email matches. The active Owner and Administrator records are resolved from the INTRACK database. Intern identity linking requires a verified Google account matching the intern's pre-registered email.

### Administrator invitation and ownership

- The Owner creates a pending invitation. New email addresses receive a Supabase verification email; already-registered, verified accounts receive a secure invitation flow.
- The recipient must sign in with Google using the exact invited email and explicitly accept the invitation.
- The invitation flow checks the authenticated user, verified email, expected invitation identity and expiry before creating the Administrator record.
- Ownership transfer requires fresh Google authentication, a matching active target account and a final review/confirmation step. The database writes the ownership change and audit record transactionally.

## Intern identity linking

- An administrator pre-registers the intern's full name, unique email address, intern code and assigned sessions.
- The intern signs in using Google.
- A trusted database function requires a confirmed Google identity and matches the exact normalized email address to one active, pre-registered intern.
- The authenticated Google user ID is linked to that intern record.
- Unknown or inactive accounts are denied. Interns cannot self-assign a role or another intern ID.

## Attendance

- Interns see only their own assigned sessions.
- The application has three built-in session types: morning, afternoon and night. Administrators configure their schedules.
- Check-in and check-out actions request device location only after an explicit user action.
- The server and database independently verify the authenticated user, office radius, GPS accuracy, session assignment, schedule, duplicate actions and check-out state.
- The database derives the intern identity from `auth.uid()`; the browser never supplies another intern's ID.
- Cambodia-local timestamps and schedule snapshots are stored in attendance records.
- The authoritative office geofence is **1,000 m**.
- Historical attendance is read-only to interns. Admin corrections require a reason and are audit logged.
- Overnight checkout is supported for an already-open session.

## Leave / permission requests

- Interns submit a date range, optional session selection and a reason.
- Requests remain pending until an active administrator or owner approves/rejects them.
- Decisions record reviewer and timestamp in a private audit log.
- Approved leave is excluded from automatic absence generation. Existing absent rows matching newly approved leave are marked excused.
- Approved leave does not block an already-open check-out.

## Intern lifecycle

- Maximum active interns: **20**, enforced by a database trigger as well as the admin form.
- Deactivation preserves the intern record, attendance, assignments and history.
- The inactive status blocks INTRACK access; the application does not delete the intern's history.
- Reactivating an intern preserves history. The intern signs in again with Google to restore access.

## Office location and working calendar

- Administrator searches for an address/place, selects the point on Google Maps or drags the pin.
- The selected coordinates are stored in the office-location table and used for server-side geofence validation.
- Administrators configure session schedules and grace periods.
- The configured work week is six days; Sunday attendance is disabled.

## Environment variables

Copy `.env.example` to `.env.local` for local development.

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key |
| `NEXT_PUBLIC_APP_URL` | Canonical application origin |
| `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED` | Set to `true` after Google OAuth is configured in Supabase |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | Referrer-restricted Maps JavaScript API key |
| `INTRACK_ADMIN_EMAIL` | One-time first-Owner bootstrap email only |
| `INTRACK_SETUP_TOKEN` | One-time first-Owner bootstrap token only |

Never commit actual `.env.local` values, Google OAuth client secrets, or Supabase secret/service-role keys. The Owner bootstrap variables are not needed after the first Owner has been claimed. OAuth client secrets remain in Supabase Auth provider settings.

## Google Maps setup

1. Enable Maps JavaScript API in Google Cloud.
2. Create a browser API key restricted by HTTP referrer to approved INTRACK hosts.
3. Restrict the key to the Maps JavaScript API.
4. Add it as `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` to the required Vercel environments.

## Database migrations

Migration files are in `supabase/migrations` and must be applied in timestamp order to a new database. The V2 migration set adds intern identity mapping, self-read RLS, the 20-active-intern database guard, leave-request/audit tables and leave-aware attendance finalization. Later provider migrations switch identity validation to Google and add secure administrator invitation/ownership workflows.

The connected INTRACK Supabase project already has the checked-in V2 migration set applied. Do not replay those migrations during the final deployment.

## Local development

Requirements: Node.js 20.9+.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Available scripts:

- `npm run dev` — local development server
- `npm run build` — production build
- `npm run start` — run the production build locally
- `npm run typecheck` — TypeScript checks

## Release and cutover

- The accepted source revision is merged from `feature/intrack-v2-platform` into `main`.
- Apply any unapplied migrations before deploying dependent code; do not replay migrations already recorded in Supabase.
- Keep the Vercel Production environment variables available to the `main` branch.
- Verify Google sign-in for the existing Owner and Administrator accounts, intern role routing, attendance/geofence behavior, leave approval and manual correction audit history after release.
- QR codes point to `/login`; anonymous name-only attendance is not permitted.
