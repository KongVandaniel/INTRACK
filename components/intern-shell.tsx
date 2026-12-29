'use client';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {CalendarCheck,Clock3,LayoutDashboard,LogOut} from 'lucide-react';
import {logout} from '@/app/admin/login/actions';
const links=[
  ['/intern','Overview',LayoutDashboard],
  ['/intern/history','Attendance history',Clock3],
  ['/intern/requests','Leave & permissions',CalendarCheck],
] as const;
export function InternShell({children,name}:{children:React.ReactNode;name:string}) {
  const pathname=usePathname();
  return <div className="shell">
    <aside className="sidebar"><div className="brand"><span className="brand-mark">I</span> INTRACK</div>
      <div className="nav-label">MY WORKSPACE</div><nav>{links.map(([href,label,Icon])=><Link key={href} href={href} className={'nav-link '+(pathname===href?'active':'')}><Icon size={17}/>{label}</Link>)}</nav>
      <div style={{marginTop:'auto'}}><div className="nav-label">ACCOUNT</div><form action={logout}><button className="nav-link" style={{width:'100%',background:'transparent',border:0,textAlign:'left'}}><LogOut size={17}/> Sign out</button></form></div>
    </aside>
    <main className="main"><header className="topbar"><div style={{fontWeight:750}}>{links.find(x=>x[0]===pathname)?.[1]||'My workspace'}</div><div style={{display:'flex',alignItems:'center',gap:11}}><span className="top-meta subtle" style={{fontSize:12}}>Asia/Phnom_Penh</span><div style={{height:34,width:34,borderRadius:99,background:'#eaf1ff',color:'#1d4ed8',display:'grid',placeItems:'center',fontWeight:800}}>{name.slice(0,1).toUpperCase()}</div><span className="top-meta" style={{fontWeight:650,fontSize:13}}>{name}</span></div></header><div className="content">{children}</div></main>
    <nav className="mobile-nav">{links.map(([href,label,Icon])=><Link key={href} href={href} className={pathname===href?'active':''}><Icon size={18}/>{label}</Link>)}</nav>
  </div>;
}
