import { login } from './actions';
import { ShieldCheck, ArrowLeft } from 'lucide-react';
import Link from 'next/link';
export default async function Login({ searchParams }: { searchParams: Promise<{error?:string}> }) {
 const { error } = await searchParams;
 return <main className="attendance-wrap"><section className="attendance-card" style={{maxWidth:420}}>
  <div className="brand-mark" style={{margin:'0 auto 18px',width:44,height:44}}>I</div>
  <div style={{textAlign:'center'}}><div className="page-title">Admin sign in</div><p className="subtle" style={{marginTop:8}}>Access the INTRACK management workspace.</p></div>
  {error==='invalid' && <div className="notice notice-error" style={{marginTop:18}}>Email or password is incorrect.</div>}
  <form action={login} style={{display:'grid',gap:16,marginTop:25}}>
   <div><label className="label">Administrator email</label><input className="field" name="email" type="email" autoComplete="username" required placeholder="you@company.com"/></div>
   <div><label className="label">Password</label><input className="field" name="password" type="password" autoComplete="current-password" required placeholder="Enter your password"/></div>
   <button className="btn btn-primary" style={{padding:13}}> <ShieldCheck size={17}/> Sign in securely</button>
  </form>
  <div style={{textAlign:'center',marginTop:22}}><Link href="/admin/setup" className="subtle" style={{fontSize:12,display:'inline-flex',gap:6,alignItems:'center',marginBottom:12}}>First-time administrator setup</Link><br/><Link href="/attendance" className="subtle" style={{fontSize:12,display:'inline-flex',gap:6,alignItems:'center'}}><ArrowLeft size={13}/> Back to attendance portal</Link></div>
 </section></main>;
}
