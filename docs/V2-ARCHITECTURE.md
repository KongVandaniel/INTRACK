# INTRACK V2 — System Architecture

## 1. Architecture principles

1. **One verified identity, one INTRACK role.** Supabase Auth establishes the signed-in identity; the INTRACK database grants the application role.
2. **No intern-supplied identity IDs.** Attendance and leave operations derive the intern from the authenticated Supabase user.
3. **Database-enforced rules.** Row Level Security, constraints, trusted RPCs and triggers are authoritative; browser validation is supplementary.
4. **Preserve records.** Deactivation blocks access without deleting attendance, intern or audit history.
5. **Controlled production releases.** Validate the feature build first, keep migrations ordered, and deploy the accepted revision to the production branch.

## 2. Application architecture

- **Web application:** Next.js App Router, TypeScript and React.
- **Identity:** Supabase Auth with Google OAuth.
- **Data:** Supabase PostgreSQL, Row Level Security and private-schema audit records.
- **Server operations:** Next.js server actions/routes and two authenticated Supabase Edge Functions.
- **Office map:** Google Maps JavaScript API.
- **Hosting and source:** Vercel and GitHub.
- **Business timezone:** `Asia/Phnom_Penh`.

## 3. Sign-in and role resolution

### Google sign-in

1. The user opens the QR portal at `/login` or the administrator sign-in at `/admin/login`.
2. Supabase Auth completes the Google OAuth flow and returns to `/auth/callback`.
3. The callback checks the authenticated Supabase user against INTRACK records.
4. Active administrators are routed to `/admin`.
5. A valid pending administrator invitation is routed to invitation acceptance.
6. A pre-registered, active intern is linked by confirmed Google identity and matching normalized email, then routed to `/intern`.
7. Unknown or inactive identities are signed out and denied access.

The application role is read from the trusted INTRACK database. It is not accepted from editable Google profile metadata or browser-supplied role values.

### Administrator invitation and ownership

- Only the active Owner can invite administrators, revoke invitations, activate/deactivate administrator accounts and transfer ownership.
- An invited person must use the invited email and the matching Google identity, then explicitly accept the invitation.
- Invitations are time-limited and tied to the expected Auth user identity.
- Ownership transfer requires fresh authentication and an explicit confirmation step. The database performs the change transactionally and records the transfer audit entry.
- Public self-registration for administrator access is not available.

## 4. Intern registration and lifecycle

- An administrator pre-registers an intern's full name, unique email, optional intern code and assigned sessions.
- The intern signs in with Google using the exact verified email on the pre-registered record.
- A trusted database function links the authenticated user to that intern record.
- An unregistered or inactive account cannot enter the intern workspace or record attendance.
- The database enforces a maximum of **20 active interns**.
- Deactivation preserves the intern row, assignments, attendance and history. The inactive status is checked on protected application actions.
- Reactivation preserves the previous history; the intern signs in again to restore access.

## 5. Role permissions

| Capability | Owner | Administrator | Intern |
|---|---:|---:|---:|
| Global dashboard and reports | Yes | Yes | No |
| View all intern records | Yes | Yes | No |
| View own attendance and history | Yes | Yes | Yes |
| Check in/out for self | No | No | Yes |
| Correct attendance | Yes | Yes | No |
| Review leave requests | Yes | Yes | No |
| Create/deactivate interns | Yes | Yes | No |
| Manage administrator accounts | Yes | No | No |
| Transfer ownership | Yes | No | No |
| Change office location and schedules | Yes | Yes | No |

## 6. Attendance workflow

- Interns can act only on sessions assigned to them.
- The three built-in session types are morning, afternoon and night. Administrators configure the working schedule and grace period.
- The QR code opens `/login`; attendance requires an authenticated, registered intern.
- Browser location is requested only after the intern explicitly starts a check-in or check-out action.
- The server/database independently validates the signed-in intern, session assignment, schedule, GPS accuracy, duplicate action state and office distance.
- The authoritative office geofence is **1,000 metres**. The database calculates distance against the saved office coordinates; browser checks are not the security boundary.
- Database timestamps and Cambodia-local schedule rules determine attendance state.
- Check-out must correspond to an open check-in; supported overnight check-outs remain tied to their original session.
- Duplicate check-ins and invalid/repeated check-outs are rejected.
- Late, absent, incomplete, present and excused states are derived from attendance events, schedule rules and approved leave.

## 7. Administrator corrections and audit history

- Administrators can correct attendance when required.
- A correction requires a reason and is recorded through the trusted database operation.
- Attendance correction history and Owner-transfer history are kept separately from ordinary intern-visible records.
- Interns can review their own attendance history but cannot alter attendance records.

## 8. Leave / permission requests

- Interns submit a date range, optional assigned-session selection and a reason.
- Requests remain pending until an active Owner or Administrator approves or rejects them.
- Decisions record the reviewer and decision time, and are written to the private leave audit history.
- Approved leave is excluded from automatic absence finalization. Matching pre-existing absence rows are marked excused.
- Approval does not prevent a valid check-out for an already-open session.

## 9. Office location and schedules

- Administrators search for a place/address, select the map point or reposition the pin, and save the office coordinates.
- The saved office coordinates are used by the database geofence.
- Administrators configure session schedules, working days and grace periods.
- The current business calendar uses a six-day working week; Sunday attendance is disabled by the applied migration.

## 10. Database and security controls

- Supabase PostgreSQL is the source of truth for identity mapping, roles, assignments, schedules, attendance and leave.
- Exposed business tables use Row Level Security.
- Sensitive bootstrap and audit records are held in the private schema.
- Privileged operations are restricted to narrowly scoped database functions or authenticated Edge Functions.
- Client-side variables use the Supabase publishable key only. The service-role/secret key is never included in browser code or committed to Git.
- Google Maps browser keys must be restricted by allowed HTTP referrers and the Maps JavaScript API.
- Local environment files are excluded from version control; only the placeholder `.env.example` belongs in the repository.

## 11. Environment configuration

Copy `.env.example` to `.env.local` for local development and fill in values from the trusted Vercel/Supabase project settings.

- `NEXT_PUBLIC_SUPABASE_URL`: Supabase project URL.
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: Supabase publishable key.
- `NEXT_PUBLIC_APP_URL`: canonical application origin.
- `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED`: enable the Google sign-in provider after Supabase Google OAuth is configured.
- `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`: referrer-restricted Google Maps browser key.
- `INTRACK_ADMIN_EMAIL` and `INTRACK_SETUP_TOKEN`: one-time first-Owner bootstrap settings only. They are not needed after the Owner has been claimed; never commit actual values.

Google OAuth client credentials and Supabase secret/service-role keys remain in the relevant provider/Edge Function secret configuration, not in the public `NEXT_PUBLIC_` environment.

## 12. Release acceptance checklist

### Authentication and access
- [ ] Active Owner can sign in with Google and reach `/admin`.
- [ ] Active Administrator can sign in and use the permitted administration tools.
- [ ] Owner-only administrator controls reject ordinary Administrators.
- [ ] A pre-registered active intern can sign in and reach `/intern`.
- [ ] Unknown, inactive and mismatched accounts are denied.
- [ ] A pending administrator invitation can be accepted only by the matching invited identity.
- [ ] Ownership transfer requires reauthentication/confirmation and creates an audit record.

### Attendance
- [ ] QR code opens `/login`.
- [ ] Intern sees only assigned sessions.
- [ ] A valid check-in and check-out record the correct session and server time.
- [ ] Refreshing or signing in again does not lose a valid open check-out.
- [ ] Duplicate or invalid attendance actions are rejected.
- [ ] Out-of-geofence and inaccurate GPS readings are rejected.
- [ ] Cross-midnight check-out behaves correctly in Cambodia time.
- [ ] No anonymous name-only route can record another intern's attendance.

### Leave, corrections and capacity
- [ ] Intern can create, view and cancel their own pending leave request.
- [ ] Owner/Administrator can approve or reject a pending request once.
- [ ] Approved leave prevents an absence and can excuse a prior absence.
- [ ] Manual attendance changes require a reason and create an audit record.
- [ ] The database rejects creation above 20 active interns.

### Data protection and recovery
- [ ] RLS prevents interns from accessing other interns' records.
- [ ] Interns cannot directly insert, update or delete attendance or review leave decisions.
- [ ] No secret/service-role credential is shipped to the browser or committed to Git.
- [ ] Supabase security findings and production runtime/build logs are reviewed.
- [ ] Database backup and recovery access are confirmed before operational use.

## 13. Final cutover notes

The final V2 application source is the `feature/intrack-v2-platform` revision accepted for production. Database migrations and Edge Functions must remain aligned with that source. The V2 migrations are applied to the connected Supabase project; do not replay them during cutover. The QR portal is authenticated and resolves intern access after Google sign-in. Keep the production environment variables available to the `main` deployment, and validate the production OAuth redirect and office map after release.
