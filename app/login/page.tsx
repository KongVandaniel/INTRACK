import {redirect} from 'next/navigation';
import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';
import {GoogleSignInButton} from '@/components/google-sign-in-button';
import {ShieldCheck} from 'lucide-react';
import {IntrackLogo} from '@/components/intrack-logo';

export const dynamic='force-dynamic';

export default async function LoginPage({
  searchParams,
}:{
  searchParams:Promise<{error?:string}>;
}) {
  const {error}=await searchParams;
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(user){
    const {data:admin}=await supabase.from('admins').select('id')
      .eq('auth_user_id',user.id).eq('active',true).maybeSingle();
    if(admin)redirect('/admin');
    const {data:intern}=await supabase.from('interns').select('id')
      .eq('auth_user_id',user.id).eq('active',true).maybeSingle();
    if(intern)redirect('/intern');
  }
  return (
    <main className="attendance-wrap">
      <section className="attendance-card" style={{maxWidth:440}}>
        <div className="attendance-logo"><IntrackLogo/></div>
        <p className="subtle" style={{textAlign:'center',margin:'8px 0 26px'}}>Secure workforce access</p>
        {error==='not-authorized'&&<div className="notice notice-error" style={{marginBottom:16}}>This Google account is not linked to an active INTRACK user. Ask an administrator to register your email first.</div>}
        {error==='oauth'&&<div className="notice notice-error" style={{marginBottom:16}}>Google sign-in could not be completed. Please try again.</div>}
        <div style={{display:'grid',gap:16}}>
          <div>
            <div style={{fontWeight:750,fontSize:17}}>Sign in to INTRACK</div>
            <p className="subtle" style={{fontSize:12,lineHeight:1.65}}>Use the Google account registered by your administrator. INTRACK opens your personal intern or administrator workspace based on your approved role.</p>
          </div>
          <GoogleSignInButton enabled={process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED==='true'}/>
          <div style={{borderTop:'1px solid var(--line)',paddingTop:14,textAlign:'center'}}>
            <Link href="/admin/login" className="subtle" style={{fontSize:12}}>Administrator sign in</Link>
          </div>
        </div>
        <div style={{borderTop:'1px solid var(--line)',marginTop:22,paddingTop:14,textAlign:'center',color:'#94a3b8',fontSize:11}}>
          <ShieldCheck size={12} style={{display:'inline',verticalAlign:'-2px',marginRight:5}}/>
          Access is restricted to registered, active users.
        </div>
      </section>
    </main>
  );
}
