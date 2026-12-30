'use client';

import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {useEffect,useState} from 'react';
import {
  LayoutDashboard,CalendarRange,Users,CalendarCheck,FileBarChart,
  Settings,LogOut,QrCode,ShieldCheck,Clock3,MapPin,AlertTriangle,
  ChevronDown,ChevronRight,SlidersHorizontal
} from 'lucide-react';
import {logout} from '@/app/admin/login/actions';
import {IntrackLogo} from '@/components/intrack-logo';

function isActive(pathname:string,href:string){
  return href==='/admin'?pathname==='/admin':pathname===href||pathname.startsWith(href+'/');
}

export function AdminShell({children,name,role}:{children:React.ReactNode;name:string;role:string}){
  const pathname=usePathname();
  const [openMenu,setOpenMenu]=useState<string|null>(null);

  const menuGroups=[
    {
      id:'attendance',
      label:'Attendance',
      Icon:CalendarRange,
      links:[
        {href:'/admin/attendance',label:'Daily records',Icon:Clock3},
        {href:'/admin/calendar',label:'Calendar',Icon:CalendarRange},
        {href:'/admin/exceptions',label:'Exceptions',Icon:AlertTriangle},
      ],
    },
    {
      id:'people',
      label:'People',
      Icon:Users,
      links:[
        {href:'/admin/interns',label:'Interns',Icon:Users},
        ...(role==='owner'?[{href:'/admin/administrators',label:'Administrators',Icon:ShieldCheck}]:[]),
      ],
    },
    {
      id:'system',
      label:'System',
      Icon:SlidersHorizontal,
      links:[
        {href:'/admin/schedules',label:'Schedules',Icon:Clock3},
        {href:'/admin/location',label:'Office location',Icon:MapPin},
        {href:'/admin/qr-code',label:'QR code',Icon:QrCode},
        {href:'/admin/settings',label:'Settings',Icon:Settings},
      ],
    },
  ];

  const activeGroup=menuGroups.find(group=>group.links.some(link=>isActive(pathname,link.href)));

  useEffect(()=>{
    setOpenMenu(null);
    const activeItem=document.querySelector('.workspace-nav .workspace-link.active, .workspace-nav .workspace-nav-trigger.active');
    activeItem?.scrollIntoView({block:'nearest',inline:'nearest',behavior:'auto'});
  },[pathname]);

  useEffect(()=>{
    const activeItem=document.querySelector('.workspace-nav .workspace-link.active, .workspace-nav .workspace-nav-trigger.active');
    activeItem?.scrollIntoView({block:'nearest',inline:'nearest',behavior:'auto'});
  },[openMenu]);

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
            <Link href="/admin" aria-current={isActive(pathname,'/admin')?'page':undefined} className={'workspace-link '+(isActive(pathname,'/admin')?'active':'')}>
              <LayoutDashboard size={16} strokeWidth={1.9}/><span>Overview</span>
            </Link>

            {menuGroups.map(({id,label,Icon,links})=>{
              const groupActive=links.some(link=>isActive(pathname,link.href));
              const expanded=openMenu===id;
              return (
                <button
                  key={id}
                  type="button"
                  className={'workspace-nav-trigger '+(groupActive?'active':'')+(expanded?' expanded':'')}
                  aria-expanded={expanded}
                  aria-controls={'workspace-subnav-'+id}
                  onClick={()=>setOpenMenu(current=>current===id?null:id)}
                >
                  <Icon size={16} strokeWidth={1.9}/>
                  <span>{label}</span>
                  <ChevronDown className="workspace-nav-chevron" size={13}/>
                </button>
              );
            })}

            <Link href="/admin/leave" aria-current={isActive(pathname,'/admin/leave')?'page':undefined} className={'workspace-link '+(isActive(pathname,'/admin/leave')?'active':'')}>
              <CalendarCheck size={16} strokeWidth={1.9}/><span>Leave</span>
            </Link>
            <Link href="/admin/reports" aria-current={isActive(pathname,'/admin/reports')?'page':undefined} className={'workspace-link '+(isActive(pathname,'/admin/reports')?'active':'')}>
              <FileBarChart size={16} strokeWidth={1.9}/><span>Reports</span>
            </Link>
          </nav>
        </div>

        {openMenu&&(()=>{
          const group=menuGroups.find(item=>item.id===openMenu);
          if(!group)return null;
          return (
            <div className="workspace-subnav-wrap" id={'workspace-subnav-'+group.id}>
              <div className="workspace-subnav-inner">
                <span className="workspace-subnav-label">{group.label}</span>
                <nav className="workspace-subnav" aria-label={group.label+' pages'}>
                  {group.links.map(({href,label,Icon})=>(
                    <Link
                      key={href}
                      href={href}
                      onClick={()=>setOpenMenu(null)}
                      aria-current={isActive(pathname,href)?'page':undefined}
                      className={'workspace-subnav-link '+(isActive(pathname,href)?'active':'')}
                    >
                      <Icon size={14} strokeWidth={1.9}/><span>{label}</span>
                      {isActive(pathname,href)&&<span className="workspace-subnav-current" aria-hidden="true"/>}
                    </Link>
                  ))}
                </nav>
                <button className="workspace-subnav-close" type="button" onClick={()=>setOpenMenu(null)} aria-label="Close navigation menu"><ChevronRight size={15}/></button>
              </div>
            </div>
          );
        })()}
        {activeGroup&&<span className="sr-only" aria-live="polite">{activeGroup.label} section</span>}
      </header>
      <main className="main"><div className="content">{children}</div></main>
    </div>
  );
}
