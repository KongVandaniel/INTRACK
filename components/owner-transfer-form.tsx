'use client';

import {useState} from 'react';
import {createClient} from '@/lib/supabase/client';
import {ArrowRight,LoaderCircle,ShieldCheck} from 'lucide-react';

type EligibleAdmin={id:string;email:string;display_name:string|null};

export function OwnerTransferForm({eligibleAdmins}:{eligibleAdmins:EligibleAdmin[]}) {
  const [targetId,setTargetId]=useState('');
  const [confirmEmail,setConfirmEmail]=useState('');
  const [confirmation,setConfirmation]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const selected=eligibleAdmins.find(item=>item.id===targetId);
  const emailMatches=Boolean(selected)&&confirmEmail.trim().toLowerCase()===selected!.email.toLowerCase();
  const canContinue=Boolean(selected)&&emailMatches&&confirmation.trim().toUpperCase()==='TRANSFER OWNERSHIP'&&!busy;

  async function verifyWithGoogle(){
    if(!canContinue)return;
    setBusy(true);
    setError('');
    try{
      const target=new URL('/admin/administrators/confirm-transfer',window.location.origin);
      target.searchParams.set('target_admin_id',selected!.id);
      target.searchParams.set('confirm_email',selected!.email);
      const callback=new URL('/auth/callback',window.location.origin);
      callback.searchParams.set('next',target.pathname+target.search);
      const supabase=createClient();
      const {error:oauthError}=await supabase.auth.signInWithOAuth({
        provider:'google',
        options:{
          scopes:'openid email profile',
          redirectTo:callback.toString(),
          queryParams:{prompt:'select_account'},
        },
      });
      if(oauthError)throw oauthError;
    }catch(cause){
      setError(cause instanceof Error?cause.message:'Google verification could not be started.');
      setBusy(false);
    }
  }

  return (
    <div style={{display:'grid',gap:13,maxWidth:570}}>
      <div>
        <label className="label" htmlFor="owner-transfer-target">New Owner</label>
        <select id="owner-transfer-target" className="field" value={targetId} onChange={event=>{setTargetId(event.target.value);setConfirmEmail('');}} required>
          <option value="">Select an active Administrator</option>
          {eligibleAdmins.map(item=><option key={item.id} value={item.id}>{item.display_name||item.email} — {item.email}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="owner-transfer-email">Confirm the new Owner's email</label>
        <input id="owner-transfer-email" className="field" type="email" value={confirmEmail} onChange={event=>setConfirmEmail(event.target.value)} autoComplete="off" placeholder={selected?.email||'Enter the selected account email'} disabled={!selected}/>
        {selected&&confirmEmail&&!emailMatches&&<p style={{fontSize:11,color:'#b91c1c',margin:'5px 0 0'}}>The email must match the selected administrator exactly.</p>}
      </div>
      <div>
        <label className="label" htmlFor="owner-transfer-phrase">Type TRANSFER OWNERSHIP to confirm</label>
        <input id="owner-transfer-phrase" className="field" value={confirmation} onChange={event=>setConfirmation(event.target.value)} autoComplete="off" placeholder="TRANSFER OWNERSHIP"/>
      </div>
      <button type="button" className="btn btn-danger" disabled={!canContinue} onClick={verifyWithGoogle} style={{justifyContent:'center',padding:12}}>
        {busy?<LoaderCircle size={16} className="animate-spin"/>:<ShieldCheck size={16}/>} Verify with Google & continue <ArrowRight size={14}/>
      </button>
      {error&&<div className="notice notice-error" role="alert">{error}</div>}
      <p className="subtle" style={{fontSize:11,margin:0}}>You'll be asked to choose your Google account again. The transfer is not made until you review and confirm it on the next screen.</p>
    </div>
  );
}
