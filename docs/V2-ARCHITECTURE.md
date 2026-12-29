# INTRACK V2 — System Architecture

## 1. Architecture principles

1. **One verified identity, one INTRACK role.** Supabase Auth identifies the person; the INTRACK database authorizes the role.
2. **No intern-supplied identity IDs.** Attendance and leave RPCs derive the intern from auth.uid().
3. **Database-enforced invariants.** RLS, constraints, transactional RPCs and triggers are authoritative; UI validation is supplementary.
4. **History is preserved.** Deactivation disables access but does not delete intern or attendance records.
5. **Production-safe releases.** Build and verify on a feature branch, apply additive migrations, then promote tested code.

## 2. Logical application map

~~~mermaid
flowchart TD
  M[Microsoft 365] --> A[Supabase Auth / Azure OAuth]
  A --> C[OAuth callback]
  C --> R{Active INTRACK record?}
  R -->|Owner / Admin| D[Administrator workspace]
  R -->|Registered active intern| I[Intern workspace]
  R -->|Unknown / inactive| X[Reject and sign out]
  D --> DB[(Supabase PostgreSQL)]
  I --> DB
  DB --> P[RLS + trusted RPCs]
  P --> G[Office geofence validation]
  P --> T[Attendance / leave / audit history]
  V[Vercel] --> D
  V --> I
  GH[GitHub] --> V
~~~

## 3. Identity and authorization

### Administrator

- Password login remains available as a recovery path.
- Microsoft sign-in is available after the Entra provider is configured.
- The active row in public.admins is the source of the Owner/Administrator role.
- An account that authenticates but has no active admin row cannot open the administrator workspace.

### Intern

- An administrator pre-registers full_name, unique work email, optional code and session assignments.
- Supabase Azure OAuth must return a confirmed organization identity.
- public.link_intern_identity() checks the Azure provider, verified email and active pre-registered intern email; it attaches the Auth user ID once.
- Inactive accounts do not resolve to an intern workspace.
- The browser cannot assign itself an intern ID or role.

### Role matrix

| Capability | Owner | Administrator | Intern |
|---|---:|---:|---:|
| Global dashboard / reports | Yes | Yes | No |
| Own attendance and history | Yes | Yes | Yes |
| All intern records | Yes | Yes | No |
| Check in/out for self | No | No | Yes |
| Correct attendance | Yes | Yes | No |
| Review leave requests | Yes | Yes | No |
| Create/deactivate interns | Yes | Yes | No |
| Manage administrators / transfer owner | Yes | No | No |
| Change office / schedules | Yes | Yes | No |

## 4. Key data relationships

- auth.users.id → admins.auth_user_id or interns.auth_user_id
- interns.id → intern_session_assignments.intern_id
- sessions.id → intern_session_assignments.session_id
- interns.id + sessions.id + Cambodia date → one attendance row
- interns.id → leave_requests.intern_id
- admins.id → leave reviewer
- Attendance correction and leave decisions create immutable/private audit entries.

The 20-active-intern limit is enforced under an advisory lock in PostgreSQL so concurrent admin actions cannot exceed the cap.

## 5. Attendance state machine

~~~mermaid
stateDiagram-v2
  [*] --> NotStarted
  NotStarted --> Present: valid check-in
  NotStarted --> Late: check-in after grace period
  Present --> Completed: valid check-out
  Late --> Late: valid check-out (late status retained)
  Present --> Incomplete: session elapsed without check-out
  Late --> Incomplete: session elapsed without check-out
  NotStarted --> Absent: session elapsed without check-in
  Absent --> Excused: approved leave
~~~

Checks on every action:

- Authenticated user resolves to one active intern.
- Session is assigned and scheduled.
- GPS accuracy is within configured maximum.
- Haversine distance is within the stored office radius (1,000 m).
- The database owns the timestamp.
- Unique session/date constraint prevents duplicates.
- Check-out must match an open check-in and be within the permitted overnight window.
- Approved leave blocks check-in but must not block a valid already-open checkout.

## 6. Leave lifecycle

~~~mermaid
flowchart TD
  S[Intern submits dates, sessions, reason] --> P[Pending]
  P --> A[Administrator / Owner review]
  A -->|Approve| AP[Approved]
  A -->|Reject| RJ[Rejected]
  P -->|Intern cancels| CN[Cancelled]
  AP --> F[Excluded from auto-absence finalizer]
  AP --> E[Existing absent rows become excused]
~~~

- Dates must be valid and not in the past.
- Reason must be supplied.
- Selected sessions must belong to the intern.
- Only pending requests can be reviewed or cancelled.
- Decision actor, decision timestamp and before/after data are audited.
- Approved leave is considered by the scheduled attendance finalizer.

## 7. Account lifecycle

- **Pre-register:** Create an active intern record with email and assigned sessions.
- **First sign-in:** Azure OAuth creates/authenticates the Supabase identity; secure linking sets auth_user_id.
- **Deactivate:** Mark intern inactive first, then remove the linked Supabase Auth account to invalidate refresh sessions. Existing short-lived access JWTs cannot be retroactively erased, so the active flag is also checked on all sensitive operations.
- **Reactivate:** Keep the same intern and attendance rows; set active true. Microsoft sign-in links a new Supabase Auth identity to the same pre-registered email.
- **Capacity:** Only active records count toward 20.

## 8. Integrations and secrets

- Entra app credentials live in Supabase Auth provider configuration, never in source control.
- The tenant-specific Azure URL restricts organizational accounts.
- Google Maps browser key is public by design; restrict by allowed HTTP referrers and API.
- Supabase secret/service-role credentials are used only inside trusted Edge Functions through platform-provided secret environment variables.
- Vercel preview and production environments have separate origins. Only approved origins should be added to Supabase Auth redirect allowlists and Google Maps referrer restrictions.

## 9. Pre-production acceptance checklist

### Authentication and roles
- [ ] Active admin signs in with password and (after configuration) Microsoft.
- [ ] Admin role is resolved from the admin table, not email or user metadata.
- [ ] Active pre-registered intern signs in and is linked by verified work email.
- [ ] Unknown Microsoft account is denied.
- [ ] Personal Microsoft account from a different tenant is denied.
- [ ] Deactivated intern cannot refresh into the application or call sensitive actions.
- [ ] Reactivated intern can sign in and re-link without losing history.

### Attendance
- [ ] QR opens /login.
- [ ] Intern sees only their assigned sessions.
- [ ] Valid check-in is recorded with server time.
- [ ] Check-out remains available after refresh or re-login.
- [ ] Duplicate check-in and repeated check-out are rejected.
- [ ] Out-of-geofence and inaccurate GPS readings are rejected.
- [ ] Overnight checkout works on the next Cambodia-local date.
- [ ] No unauthenticated route can submit an intern ID to record attendance.

### Leave and capacity
- [ ] Intern can create, inspect and cancel their own pending request.
- [ ] Admin / Owner can approve or reject once.
- [ ] Approved leave does not become absent.
- [ ] Previously generated absent records become excused on approval.
- [ ] Open check-out remains possible even if leave is subsequently approved.
- [ ] Concurrent intern creation cannot exceed 20 active accounts.

### Data protection
- [ ] RLS blocks intern access to other interns and other attendance.
- [ ] Intern cannot insert/update/delete attendance or leave decisions directly.
- [ ] Admin corrections and leave decisions are audit logged.
- [ ] No service key or OAuth secret is exposed in client code.
- [ ] Supabase security advisor and production error logs are reviewed.

## 10. Cutover notes

The feature branch is not production. The legacy QR attendance endpoint must remain available to the current production build until the V2 branch has passed acceptance tests and the production cutover is scheduled. Before the cutover, disable the legacy anonymous roster/action RPC grants and deploy the V2 app as one coordinated release.
