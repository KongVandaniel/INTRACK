'use client';

import {useCallback,useEffect,useState} from 'react';
import {useRouter} from 'next/navigation';
import {createClient,createInviteClient} from '@/lib/supabase/client';
import {ArrowRight,CheckCircle2,LoaderCircle,ShieldCheck,UserRoundCheck} from 'lucide-react';

type InviteState='checking'|'signed-out'|'wrong-account'|'needs-google'|'ready'|'invalid';

export function AdminInviteAcceptance({invitedEmail=''}:{invitedEmail?:string}) {
  const router=useRouter();
  const [state,setState]=useState<InviteState>('checking');
  const [email,setEmail]=useState(invitedEmail);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [expiresAt,setExpiresAt]=useState('');

  const loadInvitation=useCallback(async()=>{
    const supabase=createInviteClient();
    const {data:{user},error:userError}=await supabase.auth.getUser();
    if(userError||!user){
      setState('signed-out');
      return;
    }

    if(invitedEmail&&user.email?.trim().toLowerCase()!==invitedEmail.trim().toLowerCase()){
      setEmail(invitedEmail.trim().toLowerCase());
      setState('wrong-account');
      return;
    }

    const {data:invitation,error:invitationError}=await supabase.rpc('get_my_admin_invitation');
    if(invitationError||!invitation?.email){
      setState('invalid');
      return;
    }

    const inviteEmail=String(invitation.email).trim().toLowerCase();
    if(invitedEmail&&inviteEmail!==invitedEmail.trim().toLowerCase()){
      setState('invalid');
      return;
    }
    setEmail(inviteEmail);
    setExpiresAt(invitation.expires_at||'');
    const providers=Array.isArray(user.app_metadata?.providers)?user.app_metadata.providers:[];
    const hasGoogle=user.app_metadata?.provider==='google'||providers.includes('google');
    setState(hasGoogle?'ready':'needs-google');
  },[invitedEmail]);

  useEffect(()=>{
    let alive=true;
    const supabase=createInviteClient();
    const run=async()=>{
      if(alive)await loadInvitation();
    };
    void run();
    const {data:{subscription}}=supabase.auth.onAuthStateChange(event=>{
      if(['SIGNED_IN','INITIAL_SESSION','TOKEN_REFRESHED','SIGNED_OUT'].includes(event)){
        window.setTimeout(()=>{if(alive)void loadInvitation();},0);
      }
    });
    return()=>{
      alive=false;
      subscription.unsubscribe();
    };
  },[loadInvitation]);

  async function continueWithGoogle(){
    if(busy)return;
    setBusy(true);
    setError('');
    try{
      const inviteClient=createInviteClient();
      const {data:{user}}=await inviteClient.auth.getUser();
      // Supabase automatically links a verified Google identity to the existing
      // invited user when both identities use the same verified email.
      if(user){
        const {error:signOutError}=await inviteClient.auth.signOut({scope:'local'});
        if(signOutError)throw signOutError;
      }
      const supabase=createClient();
      const redirectTo=new URL('/auth/callback',window.location.origin);
      redirectTo.searchParams.set('next','/admin/accept-invite');
      const {error:oauthError}=await supabase.auth.signInWithOAuth({
        provider:'google',
        options:{
          scopes:'openid email profile',
          redirectTo:redirectTo.toString(),
          queryParams:{prompt:'select_account'},
        },
      });
      if(oauthError)throw oauthError;
    }catch(cause){
      setError(cause instanceof Error?cause.message:'Google sign-in could not be started.');
      setBusy(false);
    }
  }

  async function acceptInvitation(){
    if(busy)return;
    setBusy(true);
    setError('');
    try{
      const supabase=createClient();
      const {data:{user},error:userError}=await supabase.auth.getUser();
      if(userError||!user)throw new Error('Your Google session expired. Sign in again.');
      const providers=Array.isArray(user.app_metadata?.providers)?user.app_metadata.providers:[];
      if(user.app_metadata?.provider!=='google'&&!providers.includes('google')){
        throw new Error('Continue with the invited Google account before accepting this invitation.');
      }
      const {error:acceptError}=await supabase.rpc('accept_admin_invitation');
      if(acceptError)throw acceptError;
      router.replace('/admin?success=admin-invitation-accepted');
      router.refresh();
    }catch(cause){
      setError(cause instanceof Error?cause.message:'The invitation could not be accepted.');
      setBusy(false);
    }
  }

  return (
    <main className="attendance-wrap">
      <section className="attendance-card" style={{maxWidth:480}}>
        <div className="brand-mark" style={{margin:'0 auto 18px',width:46,height:46}}>I</div>
        <div style={{textAlign:'center'}}>
          <div className="page-title">Join INTRACK as an administrator</div>
          <p className="subtle" style={{marginTop:8}}>Your invitation was approved by the INTRACK Owner. Verify the invited email with Google to activate administrator access.</p>
        </div>

        {state==='checking'&&<div className="notice notice-info" style={{marginTop:20}}><LoaderCircle size={15} className="animate-spin" style={{display:'inline',verticalAlign:'-3px',marginRight:7}}/>Checking your Owner-approved invitation…</div>}
        {state==='invalid'&&<div className="notice notice-error" style={{marginTop:20}}>No valid pending invitation was found for this signed-in account. Ask the INTRACK Owner to issue a new invitation.</div>}
        {state==='signed-out'&&(
          <div style={{display:'grid',gap:14,marginTop:20}}>
            <div className="notice notice-info">Sign in with the Google account that the Owner invited{invitedEmail?' ('+invitedEmail+')':''}. The invitation remains pending until that exact verified email is used.</div>
            <button type="button" className="btn btn-primary" onClick={continueWithGoogle} disabled={busy} style={{width:'100%',justifyContent:'center',padding:13}}>
              {busy?<LoaderCircle size={16} className="animate-spin"/>:<span aria-hidden="true" style={{fontWeight:800,fontSize:17}}>G</span>} Continue with Google
            </button>
          </div>
        )}
        {state==='wrong-account'&&(
          <div style={{display:'grid',gap:14,marginTop:20}}>
            <div className="notice notice-error">This browser is signed in with a different Google account. The invitation is for <strong>{email}</strong>. Switch accounts to continue.</div>
            <button type="button" className="btn btn-primary" onClick={continueWithGoogle} disabled={busy} style={{width:'100%',justifyContent:'center',padding:13}}>
              {busy?<LoaderCircle size={16} className="animate-spin"/>:<span aria-hidden="true" style={{fontWeight:800,fontSize:17}}>G</span>} Switch to invited Google account
            </button>
          </div>
        )}
        {state==='needs-google'&&(
          <div style={{display:'grid',gap:14,marginTop:20}}>
            <div className="notice notice-info">
              <strong>Invitation for {email}</strong>
              <p style={{fontSize:12,margin:'6px 0 0'}}>Your email invitation is verified. One final step: connect this invitation to the same Google account before receiving admin privileges.</p>
            </div>
            <button type="button" className="btn btn-primary" onClick={continueWithGoogle} disabled={busy} style={{width:'100%',justifyContent:'center',padding:13}}>
              {busy?<LoaderCircle size={16} className="animate-spin"/>:<span aria-hidden="true" style={{fontWeight:800,fontSize:17}}>G</span>} Continue with Google
            </button>
          </div>
        )}
        {state==='ready'&&(
          <div style={{display:'grid',gap:14,marginTop:20}}>
            <div className="notice notice-success">
              <div style={{display:'flex',gap:8,alignItems:'center',fontWeight:700}}><CheckCircle2 size={17}/> Google identity verified</div>
              <div style={{fontSize:12,marginTop:6}}>Invitation for <strong>{email}</strong></div>
              {expiresAt&&<div className="subtle" style={{fontSize:11,marginTop:4}}>Expires {new Date(expiresAt).toLocaleString('en-GB',{timeZone:'Asia/Phnom_Penh'})} Cambodia time</div>}
            </div>
            <button type="button" className="btn btn-primary" onClick={acceptInvitation} disabled={busy} style={{width:'100%',justifyContent:'center',padding:13}}>
              {busy?<LoaderCircle size={16} className="animate-spin"/>:<UserRoundCheck size={17}/>} Accept invitation and activate admin
            </button>
          </div>
        )}
        {error&&<div className="notice notice-error" role="alert" style={{marginTop:14}}>{error}</div>}
        <div className="notice notice-info" style={{marginTop:18,fontSize:11}}>
          <ShieldCheck size={13} style={{display:'inline',verticalAlign:'-2px',marginRight:5}}/> Your admin role is created only after Google identity and the Owner-approved invitation are both verified.
        </div>
        <p className="subtle" style={{textAlign:'center',fontSize:11,marginTop:18}}>Wrong Google account? Sign out of Google in this browser, then reopen the invitation link.</p>
      </section>
    </main>
  );
}
