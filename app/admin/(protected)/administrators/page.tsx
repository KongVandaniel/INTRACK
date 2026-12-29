import {redirect} from 'next/navigation';
import {ShieldCheck,UserPlus,Users,Mail,Clock3,Crown,ArrowRightLeft} from 'lucide-react';
import {requireAdmin} from '@/lib/auth';
import {createClient} from '@/lib/supabase/server';
import {inviteAdmin,revokeAdminInvitation,setAdminActive} from './actions';
import {AdminInvitationCopy} from '@/components/admin-invitation-copy';
import {OwnerTransferForm} from '@/components/owner-transfer-form';

const messages:Record<string,string>={
  'invalid-email':'Enter a valid email address.',
  'invite-failed':'The invitation could not be created. Check the existing account and Auth email settings.',
  'invite-revoke-failed':'The invitation could not be revoked.',
  'admin-update-failed':'The administrator status could not be changed.',
  'admin-role-conflict':'This account still has an active Intern record. Deactivate the Intern account first, then reactivate Administrator access.',
  'transfer-invalid':'Complete every ownership-transfer confirmation field.',
  'transfer-failed':'Ownership was not transferred. The selected account may no longer be active, or one of the confirmations did not match.',
};

export const dynamic='force-dynamic';

export default async function AdministratorsPage({
  searchParams,
}:{
  searchParams:Promise<{error?:string;success?:string;delivery?:string;email?:string}>;
}) {
  const {admin}=await requireAdmin();
  if(admin.role!=='owner')redirect('/admin');

  const params=await searchParams;
  const supabase=await createClient();
  const {data,error}=await supabase.rpc('owner_list_admins');
  if(error)throw new Error('Could not load administrator management.');

  const administrators=Array.isArray(data?.admins)?data.admins:[];
  const invitations=Array.isArray(data?.invitations)?data.invitations:[];
  const eligibleAdmins=administrators
    .filter((item:any)=>item.role==='admin'&&item.active===true)
    .map((item:any)=>({id:item.id,email:item.email,display_name:item.display_name||null}));

  const formatDate=(value:string)=>new Date(value).toLocaleString('en-GB',{
    timeZone:'Asia/Phnom_Penh',dateStyle:'medium',timeStyle:'short',
  });

  return (
    <>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-end',gap:12,flexWrap:'wrap',marginBottom:22}}>
        <div>
          <h1 className="page-title">Administrators</h1>
          <p className="subtle" style={{marginTop:7}}>Manage privileged access to INTRACK. Only the current Owner can invite, deactivate or transfer ownership.</p>
        </div>
        <span className="pill pill-blue"><ShieldCheck size={13} style={{display:'inline',marginRight:5}}/> Owner controls</span>
      </div>

      {params.error&&<div className="notice notice-error" style={{marginBottom:16}}>{messages[params.error]||'Something went wrong.'}</div>}
      {params.success==='invited'&&(
        <div className="notice notice-success" style={{marginBottom:16}}>
          {params.delivery==='share-link'
            ? <>Owner-approved invitation created for <strong>{params.email||'the existing account'}</strong>. Copy the sign-in link from Pending invitations and share it through a trusted channel.</>
            : <>Google administrator invitation created for <strong>{params.email||'the invited account'}</strong>. Supabase sent the verification email. The recipient must verify the email, then continue with the matching Google account.</>}
        </div>
      )}
      {params.success==='invite-revoked'&&<div className="notice notice-success" style={{marginBottom:16}}>Pending invitation revoked.</div>}
      {params.success==='admin-updated'&&<div className="notice notice-success" style={{marginBottom:16}}>Administrator access updated.</div>}

      <div className="admin-grid" style={{alignItems:'start'}}>
        <section className="card">
          <div style={{display:'flex',alignItems:'center',gap:8,fontWeight:750,marginBottom:8}}>
            <UserPlus size={18}/> Invite an administrator
          </div>
          <p className="subtle" style={{fontSize:12,marginTop:0,marginBottom:16}}>
            Enter the person's verified email address. New accounts receive a verification email; existing Supabase accounts receive a secure Google sign-in link that you can copy below.
          </p>
          <form action={inviteAdmin} style={{display:'grid',gap:12}}>
            <div>
              <label className="label" htmlFor="admin-invite-email">Google account email</label>
              <input id="admin-invite-email" className="field" type="email" name="email" required maxLength={320} placeholder="person@gmail.com"/>
            </div>
            <button className="btn btn-primary"><Mail size={15}/> Create Owner-approved invitation</button>
          </form>
          <div className="notice notice-info" style={{marginTop:16,fontSize:12}}>
            Admin access is not granted by the link alone. The recipient must sign in with the same verified Google email and accept the Owner-approved invitation.
          </div>
        </section>

        <section className="card">
          <div style={{display:'flex',alignItems:'center',gap:8,fontWeight:750,marginBottom:8}}>
            <Users size={18}/> Access rules
          </div>
          <div style={{display:'grid',gap:12,fontSize:13}}>
            <div><strong>Owner</strong><div className="subtle" style={{fontSize:12}}>Can invite, activate or deactivate administrators, revoke invitations and transfer ownership after fresh Google verification.</div></div>
            <div><strong>Administrator</strong><div className="subtle" style={{fontSize:12}}>Can manage interns, attendance, schedules, office location, leave requests and reports. Cannot manage administrator accounts.</div></div>
            <div><strong>Identity verification</strong><div className="subtle" style={{fontSize:12}}>Each invited person must use Google with the exact invited email. One Google identity can have only one active role: Administrator or Intern. Deactivate the current role before switching.</div></div>
          </div>
        </section>
      </div>

      <section className="card" style={{marginTop:20}}>
        <div style={{fontWeight:750,marginBottom:14}}>Current administrators</div>
        {administrators.length===0?<p className="subtle">No administrator records found.</p>:(
          <div className="table-wrap" style={{border:0}}>
            <table>
              <thead><tr><th>Account</th><th>Role</th><th>Status</th><th>Since</th><th>Access</th></tr></thead>
              <tbody>{administrators.map((item:any)=>(
                <tr key={item.id}>
                  <td><div style={{fontWeight:700}}>{item.display_name||'Administrator'}</div><div className="subtle" style={{fontSize:11}}>{item.email}</div></td>
                  <td><span className={`pill ${item.role==='owner'?'pill-blue':'pill-gray'}`}>{item.role==='owner'?'Owner':'Administrator'}</span></td>
                  <td><span className={`pill ${item.active?'pill-green':'pill-gray'}`}>{item.active?'Active':'Deactivated'}</span></td>
                  <td style={{fontSize:12}}>{formatDate(item.created_at)}</td>
                  <td>
                    {item.role==='owner'?<span className="subtle" style={{fontSize:11}}>Protected Owner</span>:(
                      <form action={setAdminActive}>
                        <input type="hidden" name="admin_id" value={item.id}/>
                        <input type="hidden" name="active" value={String(item.active)}/>
                        <button className={`btn ${item.active?'btn-danger':'btn-secondary'}`} style={{padding:'6px 10px',fontSize:11}}>
                          {item.active?'Deactivate':'Reactivate'}
                        </button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card" style={{marginTop:20,border:'1px solid #f2b8b8'}}>
        <div style={{display:'flex',alignItems:'center',gap:9,fontWeight:750,marginBottom:8}}>
          <Crown size={18}/> Transfer ownership
        </div>
        <p className="subtle" style={{fontSize:12,marginTop:0,marginBottom:16}}>
          Choose an active Administrator and re-verify your Google account. INTRACK will show a final review screen before changing either role.
        </p>
        {eligibleAdmins.length===0
          ? <div className="notice notice-info">There are no active Administrator accounts eligible to receive ownership. Invite an administrator first.</div>
          : <OwnerTransferForm eligibleAdmins={eligibleAdmins}/>}
        <div className="notice notice-error" style={{marginTop:16,fontSize:12}}>
          Ownership transfer is a high-impact action. Your account remains an Administrator after transfer, but the new Owner gains all Owner-only controls.
        </div>
      </section>

      <section className="card" style={{marginTop:20}}>
        <div style={{display:'flex',alignItems:'center',gap:8,fontWeight:750,marginBottom:8}}>
          <Clock3 size={17}/> Pending invitations
        </div>
        {invitations.length===0?<p className="subtle" style={{fontSize:13}}>No pending invitations.</p>:(
          <div className="table-wrap" style={{border:0}}>
            <table>
              <thead><tr><th>Email</th><th>Sent</th><th>Expires</th><th>Secure link</th><th></th></tr></thead>
              <tbody>{invitations.map((item:any)=>(
                <tr key={item.id}>
                  <td style={{fontWeight:650}}>{item.email}</td>
                  <td style={{fontSize:12}}>{formatDate(item.created_at)}</td>
                  <td style={{fontSize:12}}>{formatDate(item.expires_at)}</td>
                  <td><AdminInvitationCopy email={item.email}/></td>
                  <td><form action={revokeAdminInvitation}><input type="hidden" name="invitation_id" value={item.id}/><button className="btn btn-danger" style={{padding:'6px 10px',fontSize:11}}>Revoke</button></form></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
