# INTRACK — Intern Attendance & Management

INTRACK is a role-based intern attendance platform for up to 20 active interns. It combines Google sign-in, intern self-service attendance, administrator oversight, office geofencing, analytics and leave approvals.

## Product roles

- **Owner / Administrator:** Manage interns, session assignments, schedules, office location, attendance corrections, leave requests, reports and administrator access.
- **Intern:** View only their own attendance and assigned sessions, check in/out, review personal statistics and submit leave requests.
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
3. Add the production/preview application origins as authorized JavaScript origins.
4. Add the Supabase Auth callback URL as the authorized redirect URI: `https://oougoylfdtparysqokkt.supabase.co/auth/v1/callback`.
5. In Supabase Dashboard → Authentication → Sign In / Providers → Google, enable Google and enter the Google Client ID and Client Secret.
6. Add approved test-user Gmail addresses in Google Auth Platform while the app is in Testing mode.
7. Add `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED=true` to the appropriate Vercel environments and redeploy.

Supabase automatically links a Google identity to an existing Supabase user when the verified email matches. This preserves the existing administrator user IDs. Daily Owner, Administrator and Intern sign-in uses Google. Password creation is not part of the administrator invitation or ownership-transfer workflow.

#### Administrator invitation and ownership

- The Owner creates a pending invitation. New email addresses receive a Supabase verification email; already-registered, verified accounts receive a secure sign-in link to share.
- The recipient must sign in with Google using the exact invited email and explicitly accept the invitation.
- The invitation RPC verifies `auth.uid()`, the confirmed email, the Google provider identity, matching invitation user ID and expiry before creating the Administrator record.
- Ownership transfer requires a fresh Google authentication, a matching active target account and a final review/confirmation step. The database enforces the freshness check and writes the ownership audit record transactionally.

## Intern identity linking

- An administrator pre-registers the intern's full name, unique Gmail address, intern code and assigned sessions.
- The intern signs in using Google.
- A trusted database function requires a confirmed Google identity and matches the exact normalized Gmail address to one active, pre-registered intern.
- The authenticated Google user ID is linked to that intern record.
- Unknown or inactive accounts are denied. Interns cannot self-assign a role or another intern ID.

## Attendance

- Interns see only their own assigned sessions.
- Check-in and check-out actions request device location only after an explicit user action.
- The server verifies the authenticated user and calls a database function that independently validates office radius, GPS accuracy, session assignment, schedule, duplicate actions and check-out state.
- The database derives the intern ID from `auth.uid()`; the browser never supplies another intern's ID.
- Cambodia-local timestamps and schedule snapshots are stored in the attendance record.
- Historical attendance is read-only to interns. Admin corrections require a reason and are audit logged.

## Leave / permission requests

- Interns submit a date range, optional session selection and a reason.
- Requests remain pending until an active administrator or owner approves/rejects them.
- Decisions record reviewer, timestamp and before/after data in a private audit log.
- Approved leave is excluded from automatic absence generation. Existing absent rows matching a newly approved request are marked excused.
- An approved leave does not block an already-open check-out.

## Intern lifecycle

- Maximum active interns: **20**, enforced by a database trigger as well as the admin form.
- Deactivation preserves the intern record, attendance, assignments and history.
- The account-management Edge Function marks the intern inactive and deletes the linked Supabase Auth account, removing refresh sessions. Outstanding access JWTs can remain valid until expiry, so sensitive routes and database operations also check active status.
- Reactivating an intern preserves history; the intern signs in again with Google to link their new Supabase Auth identity.

## Office location

- Administrator searches for an address/place, selects the point on Google Maps or drags the pin.
- The selected coordinates are stored in the existing office-location table.
- The 1,000 m server-side geofence remains authoritative.

## Environment variables

Copy `.env.example` to `.env.local` for local development.

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key |
| `NEXT_PUBLIC_APP_URL` | Canonical application origin |
| `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED` | Set to `true` only after Google OAuth is configured in Supabase |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | Restricted browser key for Maps JavaScript API |

Never commit Google OAuth client secrets or Supabase secret/service-role keys. Store OAuth secrets only in Supabase Auth provider settings.

## Google Maps setup

1. Enable Maps JavaScript API in Google Cloud.
2. Create a browser API key restricted by HTTP referrer to approved INTRACK hosts.
3. Restrict the key to the Maps JavaScript API.
4. Add it as `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` in Vercel.

## Database migrations

Migration files are in `supabase/migrations` and must be applied in timestamp order. The V2 migration adds intern identity mapping, self-read RLS, the 20-active-intern database guard, leave-request/audit tables and leave-aware attendance finalization. A later provider migration switches intern identity validation to Google.

## Local development

Requirements: Node.js 20.9+.

```bash
npm install
cp .env.example .env.local
npm run dev
```

## Release and cutover

- Use the `feature/intrack-v2-platform` preview until acceptance tests pass.
- Apply checked-in database migrations before deploying dependent application code.
- Verify Google sign-in for both existing administrators before removing password recovery.
- Keep the stable production deployment until the preview passes authentication, permissions, attendance and leave tests.
- QR codes point to `/login`; no anonymous name-only attendance is permitted.
