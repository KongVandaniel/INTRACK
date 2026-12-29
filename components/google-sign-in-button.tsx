'use client';
import {useState} from 'react';
import {createClient} from '@/lib/supabase/client';
import {LoaderCircle,ShieldCheck} from 'lucide-react';

export function GoogleSignInButton({enabled=false}:{enabled?:boolean}) {
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');

  async function signIn() {
    if(!enabled||busy)return;
    setBusy(true);
    setError('');
    try {
      const supabase=createClient();
      const {error:authError}=await supabase.auth.signInWithOAuth({
        provider:'google',
        options:{
          scopes:'openid email profile',
          redirectTo:`${window.location.origin}/auth/callback`,
          queryParams:{prompt:'select_account'},
        },
      });
      if(authError)throw authError;
    } catch(cause) {
      setError(cause instanceof Error?cause.message:'Google sign-in could not be started.');
      setBusy(false);
    }
  }

  return <div style={{display:'grid',gap:9}}>
    <button type="button" className="btn btn-secondary" onClick={signIn} disabled={!enabled||busy}
      style={{width:'100%',padding:13,justifyContent:'center',opacity:enabled?1:.58}}>
      {busy?<LoaderCircle size={17} className="animate-spin"/>:<span aria-hidden="true" style={{fontWeight:800,fontSize:17}}>G</span>}
      {busy?'Connecting to Google…':'Continue with Google'}
    </button>
    {!enabled&&<p className="subtle" style={{fontSize:11,margin:0}}>Google sign-in is not enabled yet. Finish Google OAuth setup in Supabase first.</p>}
    {error&&<div className="notice notice-error" role="alert">{error}</div>}
    <span style={{display:'flex',alignItems:'center',gap:6,justifyContent:'center',color:'#64748b',fontSize:11}}>
      <ShieldCheck size={13}/> Only registered, active INTRACK accounts can enter
    </span>
  </div>;
}
