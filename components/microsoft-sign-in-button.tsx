'use client';
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { LoaderCircle, ShieldCheck } from 'lucide-react';

export function MicrosoftSignInButton({ enabled = false }: { enabled?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function signIn() {
    if (!enabled || busy) return;
    setBusy(true); setError('');
    try {
      const supabase = createClient();
      const { error: authError } = await supabase.auth.signInWithOAuth({
        provider: 'azure',
        options: { scopes: 'email', redirectTo: `${window.location.origin}/auth/callback`, queryParams: { prompt: 'select_account' } },
      });
      if (authError) throw authError;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Microsoft sign-in could not be started.');
      setBusy(false);
    }
  }
  return <div style={{display:'grid',gap:9}}>
    <button type="button" className="btn btn-secondary" onClick={signIn} disabled={!enabled||busy} style={{width:'100%',padding:13,justifyContent:'center',opacity:enabled?1:.58}}>
      {busy?<LoaderCircle size={17} className="animate-spin"/>:<span aria-hidden="true" style={{fontSize:17,fontWeight:800}}>▦</span>}
      {busy?'Connecting to Microsoft…':'Continue with Microsoft 365'}
    </button>
    {!enabled&&<p className="subtle" style={{fontSize:11,margin:0}}>Microsoft sign-in is not enabled yet. Configure the Entra application and Supabase Azure provider first.</p>}
    {error&&<div className="notice notice-error" role="alert">{error}</div>}
    <span style={{display:'flex',alignItems:'center',gap:6,justifyContent:'center',color:'#64748b',fontSize:11}}><ShieldCheck size={13}/> Organization account required</span>
  </div>;
}
