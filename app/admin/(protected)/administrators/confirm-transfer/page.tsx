import Link from 'next/link';
import {redirect} from 'next/navigation';
import {ArrowLeft,ArrowRightLeft,ShieldAlert,ShieldCheck} from 'lucide-react';
import {requireAdmin} from '@/lib/auth';
import {createClient} from '@/lib/supabase/server';
import {transferOwnership} from '../actions';

export const dynamic='force-dynamic';

export default async function ConfirmOwnershipTransfer({
  searchParams,
}:{
  searchParams:Promise<{target_admin_id?:string;confirm_email?:string}>;
}) {
  const {admin}=await requireAdmin();
  if(admin.role!=='owner')redirect('/admin');
  const params=await searchParams;
  const targetId=params.target_admin_id||'';
  const confirmEmail=(params.confirm_email||'').trim().toLowerCase();
  if(!targetId||!confirmEmail||confirmEmail.length>320){
    return (
      <section className="card" style={{maxWidth:620}}>
        <div className="notice notice-error">The transfer request is incomplete or expired. Start again from Administrator management.</div>
        <Link className="btn btn-secondary" href="/admin/administrators" style={{marginTop:14,display:'inline-flex'}}>Back to administrators</Link>
      </section>
    );
  }

  const db=await createClient();
  const {data,error}=await db.rpc('owner_list_admins');
  if(error)throw new Error('Could not verify the selected administrator.');
  const admins=Array.isArray(data?.admins)?data.admins:[];
  const target=admins.find((item:any)=>item.id===targetId&&item.role==='admin'&&item.active===true&&String(item.email).toLowerCase()===confirmEmail);
  if(!target){
    return (
      <section className="card" style={{maxWidth:620}}>
        <div className="notice notice-error">The selected account is no longer an active Administrator, or the confirmation email does not match.</div>
        <Link className="btn btn-secondary" href="/admin/administrators" style={{marginTop:14,display:'inline-flex'}}>Back to administrators</Link>
      </section>
    );
  }

  return (
    <section className="card" style={{maxWidth:700}}>
      <div style={{display:'flex',alignItems:'center',gap:9,marginBottom:10}}>
        <div className="brand-mark" style={{width:40,height:40}}><ArrowRightLeft size={19}/></div>
        <div>
          <h1 className="page-title">Review ownership transfer</h1>
          <p className="subtle" style={{fontSize:12,margin:'4px 0 0'}}>Google verification completed. Review the exact account change before confirming.</p>
        </div>
      </div>
      <div className="notice notice-error" style={{display:'flex',gap:9,alignItems:'flex-start',marginTop:18}}>
        <ShieldAlert size={18} style={{flexShrink:0,marginTop:1}}/>
        <div><strong>This action changes who controls INTRACK.</strong><div style={{fontSize:12,marginTop:4}}>It cannot be reversed from your account after the transfer. Your own account remains an Administrator.</div></div>
      </div>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:12,marginTop:18}}>
        <div style={{border:'1px solid var(--line)',borderRadius:12,padding:14}}>
          <div className="label">Current Owner</div>
          <div style={{fontWeight:750,marginTop:6}}>{admin.display_name||'Current Owner'}</div>
          <div className="subtle" style={{fontSize:12,marginTop:3}}>{admin.email}</div>
          <span className="pill pill-blue" style={{marginTop:10}}>Will become Administrator</span>
        </div>
        <div style={{border:'1px solid var(--line)',borderRadius:12,padding:14}}>
          <div className="label">New Owner</div>
          <div style={{fontWeight:750,marginTop:6}}>{target.display_name||'Administrator'}</div>
          <div className="subtle" style={{fontSize:12,marginTop:3}}>{target.email}</div>
          <span className="pill pill-green" style={{marginTop:10}}>Will become Owner</span>
        </div>
      </div>
      <form action={transferOwnership} style={{display:'grid',gap:12,marginTop:20}}>
        <input type="hidden" name="target_admin_id" value={target.id}/>
        <input type="hidden" name="confirm_email" value={target.email}/>
        <input type="hidden" name="confirmation" value="TRANSFER OWNERSHIP"/>
        <button className="btn btn-danger" style={{justifyContent:'center',padding:13}}>
          <ShieldCheck size={16}/> Confirm and transfer ownership
        </button>
        <Link href="/admin/administrators" className="btn btn-secondary" style={{justifyContent:'center'}}>
          <ArrowLeft size={15}/> Cancel and return
        </Link>
      </form>
      <p className="subtle" style={{fontSize:11,margin:'14px 0 0'}}>The database also checks that your Google authentication is recent and that the selected account is still active before it changes either role.</p>
    </section>
  );
}
