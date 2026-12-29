import Link from 'next/link';
import {ArrowLeft,ShieldCheck} from 'lucide-react';
import {GoogleSignInButton} from '@/components/google-sign-in-button';
import {IntrackLogo} from '@/components/intrack-logo';

export default async function AdminLogin({
  searchParams,
}:{
  searchParams:Promise<{error?:string}>;
}) {
  const {error}=await searchParams;
  return (
    <main className="attendance-wrap">
      <section className="attendance-card" style={{maxWidth:440}}>
        <div style={{display:'flex',justifyContent:'center',marginBottom:18}}><IntrackLogo/></div>
        <div style={{textAlign:'center'}}>
          <div className="page-title">Administrator sign in</div>
          <p className="subtle" style={{marginTop:8}}>Secure access for Owner-approved Google accounts.</p>
        </div>
        {error==='oauth'&&<div className="notice notice-error" style={{marginTop:18}}>Google sign-in could not be completed. Please try again.</div>}
        <div style={{marginTop:24}}>
          <GoogleSignInButton enabled={process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED==='true'}/>
        </div>
        <div className="notice notice-info" style={{marginTop:18,fontSize:12}}>
          Use the exact Google email address approved by the INTRACK Owner. Public administrator registration is disabled.
        </div>
        <div style={{textAlign:'center',marginTop:22,display:'grid',gap:10}}>
          <Link href="/admin/setup" className="subtle" style={{fontSize:12}}>First-time Owner setup</Link>
          <Link href="/login" className="subtle" style={{fontSize:12,display:'inline-flex',gap:6,alignItems:'center',justifyContent:'center'}}><ArrowLeft size={13}/> Back to INTRACK sign in</Link>
          <Link href="/attendance" className="subtle" style={{fontSize:12}}>Attendance portal</Link>
        </div>
        <div style={{borderTop:'1px solid var(--line)',marginTop:20,paddingTop:14,textAlign:'center',color:'#94a3b8',fontSize:11}}>
          <ShieldCheck size={12} style={{display:'inline',verticalAlign:'-2px',marginRight:5}}/>
          Administrator privileges are checked against the INTRACK database after Google sign-in.
        </div>
      </section>
    </main>
  );
}
