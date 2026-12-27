import { redirect } from 'next/navigation';
import { ShieldCheck, UserPlus, Users, Mail, Clock3, Crown, ArrowRightLeft } from 'lucide-react';
import { requireAdmin } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { inviteAdmin, revokeAdminInvitation, setAdminActive, transferOwnership } from './actions';

const messages: Record<string, string> = {
  'invalid-email': 'Enter a valid email address.',
  'invite-failed': 'The invitation could not be sent. Check whether the email already has a Supabase account or whether Auth email delivery is available.',
  'invite-revoke-failed': 'The invitation could not be revoked.',
  'admin-update-failed': 'The administrator status could not be changed.',
  'transfer-invalid': 'Complete every ownership-transfer confirmation field.',
  'transfer-reauth-failed': 'Your current Owner password could not be verified. No transfer was made.',
  'transfer-failed': 'Ownership was not transferred. The selected account may no longer be active, or one of the confirmations did not match.',
};

export const dynamic = 'force-dynamic';

export default async function AdministratorsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; success?: string }>;
}) {
  const { admin } = await requireAdmin();
  if (admin.role !== 'owner') redirect('/admin');

  const params = await searchParams;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('owner_list_admins');
  if (error) throw new Error('Could not load administrator management.');

  const administrators = Array.isArray(data?.admins) ? data.admins : [];
  const invitations = Array.isArray(data?.invitations) ? data.invitations : [];
  const eligibleAdmins = administrators.filter(
    (item: any) => item.role === 'admin' && item.active === true,
  );

  const formatDate = (value: string) =>
    new Date(value).toLocaleString('en-GB', {
      timeZone: 'Asia/Phnom_Penh',
      dateStyle: 'medium',
      timeStyle: 'short',
    });

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap', marginBottom: 22 }}>
        <div>
          <h1 className="page-title">Administrators</h1>
          <p className="subtle" style={{ marginTop: 7 }}>Only the current Owner can invite and manage administrator access.</p>
        </div>
        <span className="pill pill-blue"><ShieldCheck size={13} style={{ display: 'inline', marginRight: 5 }} /> Owner controls</span>
      </div>

      {params.error && <div className="notice notice-error" style={{ marginBottom: 16 }}>{messages[params.error] || 'Something went wrong.'}</div>}
      {params.success === 'invited' && <div className="notice notice-success" style={{ marginBottom: 16 }}>Invitation email sent. The recipient must accept it and set their own password before gaining admin access.</div>}
      {params.success === 'invite-revoked' && <div className="notice notice-success" style={{ marginBottom: 16 }}>Pending invitation revoked.</div>}
      {params.success === 'admin-updated' && <div className="notice notice-success" style={{ marginBottom: 16 }}>Administrator access updated.</div>}

      <div className="admin-grid" style={{ alignItems: 'start' }}>
        <section className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 750, marginBottom: 8 }}>
            <UserPlus size={18} /> Invite an administrator
          </div>
          <p className="subtle" style={{ fontSize: 12, marginTop: 0, marginBottom: 16 }}>
            Enter their email address. Supabase will send a private invitation link to that address. Invitation links expire after one hour.
          </p>
          <form action={inviteAdmin} style={{ display: 'grid', gap: 12 }}>
            <div>
              <label className="label">Email address</label>
              <input className="field" type="email" name="email" required maxLength={320} placeholder="person@example.com" />
            </div>
            <button className="btn btn-primary"><Mail size={15} /> Send admin invitation</button>
          </form>
          <div className="notice notice-info" style={{ marginTop: 16, fontSize: 12 }}>
            The invited person creates their own password. They cannot become an administrator unless you send the invitation first.
          </div>
        </section>

        <section className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 750, marginBottom: 8 }}>
            <Users size={18} /> Access rules
          </div>
          <div style={{ display: 'grid', gap: 10, fontSize: 13 }}>
            <div><strong>Owner</strong><div className="subtle" style={{ fontSize: 12 }}>Can invite, activate or deactivate administrators, revoke invitations and transfer ownership.</div></div>
            <div><strong>Administrator</strong><div className="subtle" style={{ fontSize: 12 }}>Can manage attendance, interns, schedules, office location and reports. Cannot manage administrator accounts.</div></div>
            <div><strong>Approval</strong><div className="subtle" style={{ fontSize: 12 }}>Each invited person must verify the invited email and accept the Owner-approved invitation.</div></div>
          </div>
        </section>
      </div>

      <section className="card" style={{ marginTop: 20 }}>
        <div style={{ fontWeight: 750, marginBottom: 14 }}>Current administrators</div>
        {administrators.length === 0 ? <p className="subtle">No administrator records found.</p> : (
          <div className="table-wrap" style={{ border: 0 }}>
            <table>
              <thead><tr><th>Account</th><th>Role</th><th>Status</th><th>Since</th><th>Access</th></tr></thead>
              <tbody>
                {administrators.map((item: any) => (
                  <tr key={item.id}>
                    <td><div style={{ fontWeight: 700 }}>{item.display_name || 'Administrator'}</div><div className="subtle" style={{ fontSize: 11 }}>{item.email}</div></td>
                    <td><span className={`pill ${item.role === 'owner' ? 'pill-blue' : 'pill-gray'}`}>{item.role === 'owner' ? 'Owner' : 'Administrator'}</span></td>
                    <td><span className={`pill ${item.active ? 'pill-green' : 'pill-gray'}`}>{item.active ? 'Active' : 'Deactivated'}</span></td>
                    <td style={{ fontSize: 12 }}>{formatDate(item.created_at)}</td>
                    <td>
                      {item.role === 'owner' ? <span className="subtle" style={{ fontSize: 11 }}>Protected Owner</span> : (
                        <form action={setAdminActive}>
                          <input type="hidden" name="admin_id" value={item.id} />
                          <input type="hidden" name="active" value={String(item.active)} />
                          <button className={`btn ${item.active ? 'btn-danger' : 'btn-secondary'}`} style={{ padding: '6px 10px', fontSize: 11 }}>
                            {item.active ? 'Deactivate' : 'Reactivate'}
                          </button>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card" style={{ marginTop: 20, border: '1px solid #f2b8b8' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, fontWeight: 750, marginBottom: 8 }}>
          <Crown size={18} /> Transfer ownership
        </div>
        <p className="subtle" style={{ fontSize: 12, marginTop: 0, marginBottom: 16 }}>
          Transfer the Owner role to an active Administrator. Your account will remain active as an Administrator, while the selected person gains Owner controls.
        </p>

        {eligibleAdmins.length === 0 ? (
          <div className="notice notice-info">There are no active Administrator accounts eligible to receive ownership. Invite an administrator first.</div>
        ) : (
          <form action={transferOwnership} style={{ display: 'grid', gap: 12, maxWidth: 560 }}>
            <div>
              <label className="label">New Owner</label>
              <select className="field" name="target_admin_id" required defaultValue="">
                <option value="" disabled>Select an active Administrator</option>
                {eligibleAdmins.map((item: any) => (
                  <option key={item.id} value={item.id}>
                    {item.display_name || item.email} — {item.email}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Confirm the new Owner's email</label>
              <input className="field" type="email" name="confirm_email" required maxLength={320} autoComplete="off" placeholder="Enter the selected person's exact email" />
            </div>
            <div>
              <label className="label">Your current Owner password</label>
              <input className="field" type="password" name="current_password" required autoComplete="current-password" />
            </div>
            <div>
              <label className="label">Type TRANSFER OWNERSHIP to confirm</label>
              <input className="field" type="text" name="confirmation" required autoComplete="off" placeholder="TRANSFER OWNERSHIP" />
            </div>
            <button className="btn btn-danger" style={{ justifyContent: 'center' }}>
              <ArrowRightLeft size={15} /> Transfer Owner role
            </button>
          </form>
        )}
        <div className="notice notice-error" style={{ marginTop: 16, fontSize: 12 }}>
          This is a high-impact action. The transfer is immediate and cannot be undone by your account after completion. Your Administrator access remains, but you will lose access to this page and all Owner-only controls.
        </div>
      </section>

      <section className="card" style={{ marginTop: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 750, marginBottom: 8 }}>
          <Clock3 size={17} /> Pending invitations
        </div>
        {invitations.length === 0 ? <p className="subtle" style={{ fontSize: 13 }}>No pending invitations.</p> : (
          <div className="table-wrap" style={{ border: 0 }}>
            <table>
              <thead><tr><th>Email</th><th>Sent</th><th>Expires</th><th></th></tr></thead>
              <tbody>
                {invitations.map((item: any) => (
                  <tr key={item.id}>
                    <td style={{ fontWeight: 650 }}>{item.email}</td>
                    <td style={{ fontSize: 12 }}>{formatDate(item.created_at)}</td>
                    <td style={{ fontSize: 12 }}>{formatDate(item.expires_at)}</td>
                    <td><form action={revokeAdminInvitation}><input type="hidden" name="invitation_id" value={item.id} /><button className="btn btn-danger" style={{ padding: '6px 10px', fontSize: 11 }}>Revoke</button></form></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
