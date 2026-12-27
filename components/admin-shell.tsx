'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard, CalendarDays, Users, Clock3, MapPin, FileBarChart,
  Settings, LogOut, QrCode, ShieldCheck,
} from 'lucide-react';
import { logout } from '@/app/admin/login/actions';

const baseLinks = [
  ['/admin', 'Overview', LayoutDashboard],
  ['/admin/calendar', 'Calendar', CalendarDays],
  ['/admin/attendance', 'Attendance', Clock3],
  ['/admin/interns', 'Interns', Users],
  ['/admin/schedules', 'Schedules', Clock3],
  ['/admin/location', 'Office location', MapPin],
  ['/admin/qr-code', 'QR code', QrCode],
  ['/admin/reports', 'Reports', FileBarChart],
] as const;

const ownerLink = ['/admin/administrators', 'Administrators', ShieldCheck] as const;

export function AdminShell({
  children,
  name,
  role,
}: {
  children: React.ReactNode;
  name: string;
  role: string;
}) {
  const pathname = usePathname();
  const links = role === 'owner'
    ? [...baseLinks.slice(0, 4), ownerLink, ...baseLinks.slice(4)]
    : baseLinks;

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark">I</span> INTRACK</div>
        <div className="nav-label">WORKSPACE</div>
        <nav>
          {links.map(([href, label, Icon]) => (
            <Link key={href} href={href} className={'nav-link ' + (pathname === href ? 'active' : '')}>
              <Icon size={17} />{label}
            </Link>
          ))}
        </nav>
        <div style={{ marginTop: 'auto' }}>
          <div className="nav-label">ACCOUNT</div>
          <Link href="/admin/settings" className={'nav-link ' + (pathname === '/admin/settings' ? 'active' : '')}>
            <Settings size={17} /> Settings
          </Link>
          <form action={logout}>
            <button className="nav-link" style={{ width: '100%', background: 'transparent', border: 0, textAlign: 'left' }}>
              <LogOut size={17} /> Sign out
            </button>
          </form>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div style={{ fontWeight: 700 }}>{links.find(x => x[0] === pathname)?.[1] || 'Settings'}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span className="top-meta subtle" style={{ fontSize: 12 }}>Asia/Phnom_Penh</span>
            <div style={{ height: 34, width: 34, borderRadius: 99, background: '#eaf1ff', color: '#1d4ed8', display: 'grid', placeItems: 'center', fontWeight: 800 }}>
              {name.slice(0, 1).toUpperCase()}
            </div>
            <span className="top-meta" style={{ fontWeight: 650, fontSize: 13 }}>{name}</span>
          </div>
        </header>
        <div className="content">{children}</div>
      </main>

      <nav className="mobile-nav">
        {links.slice(0, 5).map(([href, label, Icon]) => (
          <Link key={href} href={href} className={pathname === href ? 'active' : ''}>
            <Icon size={18} />{label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
