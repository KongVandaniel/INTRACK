# INTRACK — Intern Attendance & Management

INTRACK is a role-based intern attendance platform for a small workforce of up to 20 active interns. It combines Microsoft 365 sign-in, self-service attendance, administrator oversight, office geofencing, analytics and leave approvals.

## Product roles

- **Owner / Administrator:** Manage interns, session assignments, schedules, office location, attendance corrections, leave requests, reports and administrator access.
- **Intern:** View only their own attendance and assigned sessions, check in/out, review personal statistics and submit leave requests.
- **Unregistered or inactive account:** Cannot open either workspace or record attendance.

The application role comes from the INTRACK database, never from user-editable Microsoft profile metadata.

## Technology

- Next.js App Router, TypeScript and React
- Supabase Auth and PostgreSQL with Row Level Security
- Microsoft Entra ID (Microsoft 365) as the external identity provider
- Vercel hosting and GitHub source control
- Google Maps JavaScript API for the office-location picker
- Cambodia timezone: **Asia/Phnom_Penh**

## Key workflows

### Microsoft 365 sign-in

1. An administrator pre-registers an intern's Microsoft 365 work email and assigns sessions.
2. The intern selects **Continue with Microsoft 365**.
3. Supabase Auth authenticates the user through the Azure provider.
4. INTRACK checks the authenticated Supabase user ID against the active administrator roster. If not an admin, a database function links the confirmed Microsoft identity to exactly one active pre-registered intern by email.
5. The user is sent to the correct workspace. Unknown, unlinked and inactive users are denied.

**Important:** Microsoft Entra ID credentials and the tenant restriction must be configured before enabling Microsoft sign-in. The repository intentionally defaults NEXT_PUBLIC_MICROSOFT_AUTH_ENABLED to false.

### Attendance

- Interns see only their own assigned sessions.
- Check-in and check-out actions request device location only after an explicit user action.
- The server verifies the authenticated user and calls a database function that independently validates the office radius, GPS accuracy, session assignment, schedule, duplicate actions and check-out state.
- The database derives the intern ID from auth.uid(); the browser never supplies another intern's ID.
- Cambodia-local timestamps and schedule snapshots are stored in the attendance record.
- Historical attendance is read-only to interns. Admin corrections require a reason and are audit logged.

### Leave / permission requests

- Interns submit a date range, optional session selection and a reason.
- Requests remain pending until an active administrator or owner approves/rejects them.
- Decisions record the reviewer and time and are included in the private audit log.
- Approved leave is excluded from automatic absence generation. Existing absent rows matching a newly approved request are marked excused.
- An approved leave does not block an already-open check-out.

### Intern lifecycle

- Maximum active interns: **20**, enforced by a database trigger as well as the admin form.
- Deactivation preserves the intern record, attendance, assignments and history.
- The account-management Edge Function marks the intern inactive and deletes the linked Supabase Auth account, which removes refresh sessions. An outstanding access JWT can remain cryptographically valid until expiry, so every sensitive route and database operation also checks active status.
- Reactivating the intern frees/uses one of the 20 active places; the intern signs in with Microsoft 365 again to re-link the account.

### Office location

- Administrator searches for an address/place, selects the point on Google Maps or drags the pin.
- The selected coordinates are stored in the existing office-location table.
- The existing 1,000 m server-side geofence remains authoritative. The map is a setup interface, not the attendance validator.

## Environment variables

Copy .env.example to .env.local for local development.

| Variable | Purpose |
|---|---|
| NEXT_PUBLIC_SUPABASE_URL | Supabase project URL |
| NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | Supabase publishable key |
| NEXT_PUBLIC_APP_URL | Canonical application origin |
| NEXT_PUBLIC_MICROSOFT_AUTH_ENABLED | Set to true only after Entra + Supabase Azure Auth are configured |
| NEXT_PUBLIC_GOOGLE_MAPS_API_KEY | Restricted browser key for Maps JavaScript API |

Do not add Supabase secret/service-role keys to .env.example, browser variables, GitHub or client code. Supabase Edge Functions use the platform-provided secret-key environment.

## Microsoft Entra / Supabase Auth setup

1. Register a Web application in Microsoft Entra ID.
2. Use the Supabase callback URL: https://oougoylfdtparysqokkt.supabase.co/auth/v1/callback.
3. Configure a single-tenant organization application. In Supabase Auth > Providers > Azure, use the Entra client ID and secret and set the Azure tenant URL to https://login.microsoftonline.com/TENANT_ID.
4. Request the email OAuth scope. Configure Microsoft's xms_edov optional claim and verify the tenant/email-verification behavior before enabling production sign-in.
5. In Supabase Auth URL configuration, set the Site URL to the live app origin and allow the local, preview and production /auth/callback redirect URLs that you actually use.
6. Set NEXT_PUBLIC_MICROSOFT_AUTH_ENABLED=true in Vercel and redeploy after provider configuration.

The OAuth client secret belongs only in Supabase Auth provider settings. Never commit it or put it in a NEXT_PUBLIC_ variable.

## Google Maps setup

1. Create a Google Cloud project with billing configured.
2. Enable **Maps JavaScript API**.
3. Create a browser API key restricted by HTTP referrer to the INTRACK production and approved preview hosts.
4. Restrict that key to the Maps JavaScript API.
5. Add it as NEXT_PUBLIC_GOOGLE_MAPS_API_KEY in Vercel and redeploy.

Without the key, the settings page keeps a coordinate-entry fallback; the interactive map picker will not load.

## Database migrations

Migration files are in supabase/migrations and must be applied in timestamp order to the intended Supabase project. INTRACK V2 adds:

- Intern email and Supabase Auth identity mapping
- Intern self-read Row Level Security policies
- The 20-active-intern database guard
- Leave request and private audit tables
- Identity-derived attendance and leave RPCs
- Leave-aware automatic attendance finalization

Do not manually edit production tables to reproduce these changes. Apply the checked-in migration and verify the resulting schema and RLS policies.

## Local development

Requirements: Node.js 20.9+.

~~~bash
npm install
cp .env.example .env.local
npm run dev
~~~

Other scripts:

~~~bash
npm run build
npm run typecheck
~~~

## Release and cutover

- Work on a feature branch and verify its Vercel preview before merging to main.
- Apply the additive database migration before deploying the V2 application code.
- Configure and verify Microsoft Entra and Google Maps before enabling their controls.
- Keep production on the current stable deployment until preview acceptance checks pass.
- After the V2 cutover, QR codes must point to /login, not the legacy name-only attendance portal.
- Keep Supabase RLS and server-side role checks as the authorization boundary.

See docs/V2-ARCHITECTURE.md for the system design and release checklist.
