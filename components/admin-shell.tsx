'use client';

import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {
  LayoutDashboard,CalendarDays,Users,Clock3,MapPin,FileBarChart,
  Settings,LogOut,QrCode,ShieldCheck,CalendarCheck,AlertTriangle
} from 'lucide-react';
import {logout} from '@/app/admin/login/actions';
import {IntrackLogo} from '@/components/intrack-logo';

const baseLinks=[
  ['/admin','Overview',LayoutDashboard],
  ['/admin/calendar','Calendar',CalendarDays],
  ['/admin/attendance','Attendance',Clock3],
  ['/admin/exceptions','Exceptions',AlertTriangle],
  ['/admin/interns','Interns',Users],
  ['/admin/leave','Leave requests',CalendarCheck],
  ['/admin/schedules','Schedules',Clock3],
  ['/admin/location','Office location',MapPin],
  ['/admin/qr-code','QR code',QrCode],
  ['/admin/reports','Reports',FileBarChart],
  ['/admin/settings','Settings',Settings],
] as const;
const ownerLink=['/admin/administrators','Administrators',ShieldCheck] as const;

function isActive(pathname:string,href:string){
  return href==='/admin'?pathname==='/admin':pathname===href||pathname.startsWith(href+'/');
}

export function AdminShell({children,name,role}:{children:React.ReactNode;name:string;role:string}){
  const pathname=usePathname();
  const links=role==='owner'
    ? [...baseLinks.slice(0,6),ownerLink,...baseLinks.slice(6)]
    : baseLinks;

  return (
    <div className="shell">
      <header className="workspace-header">
        <div className="workspace-brandbar">
          <Link href="/admin" className="workspace-brand-link" aria-label="INTRACK administrator overview">
            <IntrackLogo/>
          </Link>
          <div className="workspace-account">
            <span className="workspace-role">{role==='owner'?'OWNER':'ADMIN'}</span>
            <span className="workspace-avatar" aria-hidden="true">{name.trim().slice(0,1).toUpperCase()}</span>
            <span className="workspace-account-name" title={name}>{name}</span>
            <form action={logout}>
              <button className="workspace-signout" type="submit"><LogOut size={15}/><span>Sign out</span></button>
            </form>
          </div>
        </div>
        <div className="workspace-nav-scroll">
          <nav className="workspace-nav" aria-label="Administrator navigation">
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
