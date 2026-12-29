'use client';

import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {CalendarCheck,Clock3,LayoutDashboard,LogOut} from 'lucide-react';
import {logout} from '@/app/admin/login/actions';
import {IntrackLogo} from '@/components/intrack-logo';

const links=[
  ['/intern','Overview',LayoutDashboard],
  ['/intern/history','Attendance history',Clock3],
  ['/intern/requests','Leave & permissions',CalendarCheck],
] as const;

function isActive(pathname:string,href:string){
  return href==='/intern'?pathname==='/intern':pathname===href||pathname.startsWith(href+'/');
}

export function InternShell({children,name}:{children:React.ReactNode;name:string}) {
  const pathname=usePathname();
  return (
    <div className="shell">
      <header className="workspace-header">
        <div className="workspace-brandbar">
          <Link href="/intern" className="workspace-brand-link" aria-label="INTRACK intern overview">
            <IntrackLogo/>
          </Link>
          <div className="workspace-account">
            <span className="workspace-role">INTERN</span>
            <span className="workspace-avatar" aria-hidden="true">{name.trim().slice(0,1).toUpperCase()}</span>
            <span className="workspace-account-name" title={name}>{name}</span>
            <form action={logout}>
              <button className="workspace-signout" type="submit"><LogOut size={15}/><span>Sign out</span></button>
            </form>
          </div>
        </div>
        <div className="workspace-nav-scroll">
          <nav className="workspace-nav intern-navigation" aria-label="Intern navigation">
            {links.map(([href,label,Icon])=>(
              <Link key={href} href={href} className={'workspace-link '+(isActive(pathname,href)?'active':'')}>
                <Icon size={16} strokeWidth={1.9}/><span>{label}</span>
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main className="main"><div className="content">{children}</div></main>
    </div>
  );
}
