import Link from 'next/link';
import {
  Users,Clock3,AlertTriangle,ArrowUpRight,CalendarDays,
  CalendarRange,CheckCircle2,ChevronRight
} from 'lucide-react';
import {createClient} from '@/lib/supabase/server';
import {todayLocal,formatTime} from '@/lib/utils';
import {AttendanceOverviewChart} from '@/components/attendance-overview-chart';

export const dynamic='force-dynamic';

export default async function Dashboard({
  searchParams,
}:{
  searchParams:Promise<{success?:string}>;
}){
  const params=await searchParams;
  const db=await createClient();
  const today=todayLocal();

  // Finalize today's scheduled sessions only. Historical dates remain read-only.
  await db.rpc('finalize_attendance_for_date',{p_date:today});

  const todayDate=new Date(`${today}T00:00:00.000Z`);
  const startDate=new Date(todayDate);
  startDate.setUTCDate(startDate.getUTCDate()-6);
  const chartStartDate=startDate.toISOString().slice(0,10);
  const weekday=new Date(`${today}T12:00:00+07:00`).getDay();
  const [localHour,localMinute]=new Intl.DateTimeFormat('en-GB',{
    timeZone:'Asia/Phnom_Penh',
    hour:'2-digit',
    minute:'2-digit',
    hourCycle:'h23',
  }).format(new Date()).split(':').map(Number);
  const nowMinutes=localHour*60+localMinute;

  const [
    {count:internCount},
    {data:records},
    {data:trendRecords},
    {data:sessions},
    {data:schedules},
  ]=await Promise.all([
    db.from('interns').select('*',{count:'exact',head:true}).eq('active',true),
    db.from('attendance')
      .select('id,session_id,status,checked_in_at,checked_out_at,interns(full_name),sessions(name)')
      .eq('attendance_date',today),
    db.from('attendance')
      .select('attendance_date,status')
      .gte('attendance_date',chartStartDate)
      .lte('attendance_date',today)
      .order('attendance_date'),
    db.from('sessions').select('id,name,code').eq('active',true).order('sort_order'),
    db.from('session_schedules')
      .select('session_id,start_time,end_time,active')
      .eq('day_of_week',weekday),
  ]);

  const list=[...(records||[])].sort((a:any,b:any)=>{
    const aTime=a.checked_in_at?new Date(a.checked_in_at).getTime():0;
    const bTime=b.checked_in_at?new Date(b.checked_in_at).getTime():0;
    return bTime-aTime;
  });
  const present=list.filter((record:any)=>record.status==='present'||record.status==='completed').length;
  const late=list.filter((record:any)=>record.status==='late').length;
  const incomplete=list.filter((record:any)=>record.status==='incomplete').length;
  const absent=list.filter((record:any)=>record.status==='absent').length;
  const needsReview=late+incomplete+absent;

  const sessionCards=(sessions||[]).map((session:any)=>{
    const schedule=(schedules||[]).find((item:any)=>item.session_id===session.id);
    let state='Off today';
    let stateClass='session-state--off';
    if(schedule?.active){
      const start=(schedule.start_time as string).slice(0,5).split(':').map(Number);
      const end=(schedule.end_time as string).slice(0,5).split(':').map(Number);
      const startMinutes=start[0]*60+start[1];
      const endMinutes=end[0]*60+end[1];
      if(nowMinutes<startMinutes){state='Upcoming';stateClass='session-state--upcoming'}
      else if(nowMinutes<endMinutes){state='In progress';stateClass='session-state--live'}
      else{state='Finished';stateClass='session-state--finished'}
    }
    const checkIns=list.filter((record:any)=>record.session_id===session.id&&Boolean(record.checked_in_at)).length;
    return {id:session.id,name:session.name,state,stateClass,schedule,checkIns};
  });

  const chartDays=Array.from({length:7},(_,index)=>{
    const date=new Date(startDate);
    date.setUTCDate(date.getUTCDate()+index);
    const key=date.toISOString().slice(0,10);
    const dayRecords=(trendRecords||[]).filter((record:any)=>record.attendance_date===key);
    return {
      date:key,
      label:`${new Intl.DateTimeFormat('en-US',{weekday:'short',timeZone:'UTC'}).format(date)} ${date.getUTCDate()}`,
      present:dayRecords.filter((record:any)=>record.status==='present'||record.status==='completed').length,
      late:dayRecords.filter((record:any)=>record.status==='late').length,
      absent:dayRecords.filter((record:any)=>record.status==='absent').length,
      incomplete:dayRecords.filter((record:any)=>record.status==='incomplete').length,
      total:dayRecords.length,
    };
  });

  return (
    <>
      {params.success==='ownership-transferred'&&(
        <div className="notice notice-success" style={{marginBottom:18}}>
          Ownership was transferred successfully. Your account is now an Administrator and retains operational access, but no longer has Owner-only controls.
        </div>
      )}

      <div className="page-heading-row dashboard-heading">
        <div>
          <span className="page-eyebrow">ADMINISTRATOR WORKSPACE</span>
          <h1 className="page-title">Good day, administrator</h1>
          <p className="subtle">Attendance overview for <strong>{today}</strong> · Cambodia time</p>
        </div>
        <Link href="/admin/attendance" className="btn btn-primary"><CalendarDays size={16}/> Daily records</Link>
      </div>

      <section className="dashboard-kpi-grid" aria-label="Today's attendance summary">
        <article className="card dashboard-kpi dashboard-kpi--people">
          <div className="dashboard-kpi-top"><span className="dashboard-kpi-label">Active interns</span><span className="dashboard-kpi-icon"><Users size={17}/></span></div>
          <div className="dashboard-kpi-value">{internCount||0}</div>
          <p className="dashboard-kpi-note">Currently active accounts</p>
        </article>
        <article className="card dashboard-kpi dashboard-kpi--attended">
          <div className="dashboard-kpi-top"><span className="dashboard-kpi-label">Attended sessions</span><span className="dashboard-kpi-icon"><CheckCircle2 size={17}/></span></div>
          <div className="dashboard-kpi-value">{present}</div>
          <p className="dashboard-kpi-note">On-time or completed</p>
        </article>
        <article className="card dashboard-kpi dashboard-kpi--late">
          <div className="dashboard-kpi-top"><span className="dashboard-kpi-label">Late arrivals</span><span className="dashboard-kpi-icon"><Clock3 size={17}/></span></div>
          <div className="dashboard-kpi-value">{late}</div>
          <p className="dashboard-kpi-note">Recorded beyond grace period</p>
        </article>
        <article className={'card dashboard-kpi '+(needsReview?'dashboard-kpi--review':'dashboard-kpi--clear')}>
          <div className="dashboard-kpi-top"><span className="dashboard-kpi-label">Needs review</span><span className="dashboard-kpi-icon"><AlertTriangle size={17}/></span></div>
          <div className="dashboard-kpi-value">{needsReview}</div>
          <p className="dashboard-kpi-note">{late} late · {incomplete} incomplete · {absent} absent</p>
        </article>
      </section>

      <section className="dashboard-session-section" aria-labelledby="dashboard-sessions-title">
        <div className="dashboard-section-heading">
          <div>
            <h2 id="dashboard-sessions-title" className="section-title">Today's sessions</h2>
            <p className="subtle">Live schedule status and check-ins recorded for each session.</p>
          </div>
          <Link href="/admin/schedules" className="dashboard-text-link">Manage schedules <ArrowUpRight size={14}/></Link>
        </div>
        {sessionCards.length===0?(
          <div className="dashboard-empty-state">No active attendance sessions are configured.</div>
        ):(
          <div className="dashboard-session-grid">
            {sessionCards.map((session:any)=>(
              <article key={session.id} className="card dashboard-session-card">
                <div className="dashboard-session-top">
                  <span className="dashboard-session-name">{session.name}</span>
                  <span className={'session-state '+session.stateClass}>{session.state}</span>
                </div>
                <div className="dashboard-session-time">
                  {session.schedule?.active
                    ? `${String(session.schedule.start_time).slice(0,5)} — ${String(session.schedule.end_time).slice(0,5)}`
                    : 'No active schedule today'}
                </div>
                <div className="dashboard-session-foot">
                  <span className="dashboard-session-count">{session.checkIns}</span>
                  <span>check-ins recorded</span>
                  <Link href="/admin/attendance" aria-label={`View attendance records for ${session.name}`}><ChevronRight size={16}/></Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <AttendanceOverviewChart data={chartDays}/>

      <div className="admin-grid dashboard-bottom-grid">
        <section className="card dashboard-attendance-panel">
          <div className="dashboard-panel-heading">
            <div>
              <h2 className="section-title">Attendance recorded today</h2>
              <p className="subtle">Latest check-in activity across all active sessions.</p>
            </div>
            <Link href="/admin/attendance" className="dashboard-text-link">View all <ArrowUpRight size={14}/></Link>
          </div>
          {list.length===0?(
            <div className="dashboard-empty-state">No attendance has been recorded today.</div>
          ):(
            <div className="table-wrap dashboard-table-wrap">
              <table>
                <thead><tr><th>Intern</th><th>Session</th><th>Check-in</th><th>Status</th></tr></thead>
                <tbody>
                  {list.slice(0,8).map((record:any)=>(
                    <tr key={record.id}>
                      <td className="dashboard-intern-name">{record.interns?.full_name||'—'}</td>
                      <td>{record.sessions?.name||'—'}</td>
                      <td>{formatTime(record.checked_in_at)}</td>
                      <td><span className={`pill ${record.status==='late'?'pill-amber':record.status==='incomplete'?'pill-blue':record.status==='absent'?'pill-red':'pill-green'}`}>{record.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <aside className="card dashboard-actions-panel">
          <div className="dashboard-panel-heading">
            <div>
              <h2 className="section-title">Quick actions</h2>
              <p className="subtle">The tasks administrators use most.</p>
            </div>
          </div>
          <Link className="dashboard-action-link dashboard-action-link--primary" href="/admin/exceptions">
            <span className="dashboard-action-icon"><AlertTriangle size={17}/></span>
            <span><strong>Review exceptions</strong><small>Late, incomplete and absent records</small></span>
            <ArrowUpRight size={15}/>
          </Link>
          <Link className="dashboard-action-link" href="/admin/interns">
            <span className="dashboard-action-icon"><Users size={17}/></span>
            <span><strong>Manage interns</strong><small>Accounts, assignments and status</small></span>
            <ArrowUpRight size={15}/>
          </Link>
          <div className="dashboard-actions-note">
            Approved leave is excluded from absence finalization. An absence is only shown after its scheduled session has ended.
          </div>
        </aside>
      </div>
    </>
  );
}
