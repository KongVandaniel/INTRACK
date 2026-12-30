import Link from 'next/link';
import {CalendarDays,CheckCircle2,Clock3,Percent,ArrowUpRight} from 'lucide-react';
import {createClient} from '@/lib/supabase/server';
import {requireIntern} from '@/lib/auth';
import {todayLocal} from '@/lib/utils';
import {AttendanceMiniChart} from '@/components/attendance-mini-chart';
import {InternAttendanceActions} from '@/components/intern-attendance-actions';
export const dynamic='force-dynamic';
function dateLabel(value:string){return new Date(value+'T12:00:00+07:00').toLocaleDateString('en-GB',{day:'2-digit',month:'short',timeZone:'Asia/Phnom_Penh'});}
export default async function InternDashboard(){
 const {intern}=await requireIntern();
 const db=await createClient();
 const today=todayLocal();
 const yesterday=new Date(new Date(today+'T12:00:00+07:00').getTime()-86400000).toLocaleDateString('en-CA',{timeZone:'Asia/Phnom_Penh'});
 const dow=new Date(today+'T12:00:00+07:00').getDay();
 const [recordsResult,assignmentsResult,schedulesResult,requestsResult]=await Promise.all([
  db.from('attendance').select('id,attendance_date,status,checked_in_at,checked_out_at,session_id,sessions(name)').eq('intern_id',intern.id).order('attendance_date',{ascending:false}).limit(90),
  db.from('intern_session_assignments').select('session_id,sessions(id,name,code)').eq('intern_id',intern.id).eq('active',true),
  db.from('session_schedules').select('session_id,start_time,end_time,grace_minutes').eq('day_of_week',dow).eq('active',true),
  db.from('leave_requests').select('id,status').eq('intern_id',intern.id)
 ]);
 const attendance=recordsResult.data||[];
 const present=attendance.filter((r:any)=>['present','late','completed'].includes(r.status)).length;
 const late=attendance.filter((r:any)=>r.status==='late').length;
 const rate=attendance.length?Math.round(present/attendance.length*100):0;
 const recentDays=Array.from({length:7},(_,i)=>new Date(new Date(today+'T12:00:00+07:00').getTime()-(6-i)*86400000).toLocaleDateString('en-CA',{timeZone:'Asia/Phnom_Penh'}));
 const trend=recentDays.map(date=>attendance.filter((r:any)=>r.attendance_date===date&&['present','late','completed'].includes(r.status)).length);
 const trendLabels=recentDays.map(date=>new Date(date+'T12:00:00+07:00').toLocaleDateString('en-US',{weekday:'short',timeZone:'Asia/Phnom_Penh'}));
 const sessions=(assignmentsResult.data||[]).flatMap((a:any)=>{
  const s=Array.isArray(a.sessions)?a.sessions[0]:a.sessions;
  if(!s)return [];
  const schedule=(schedulesResult.data||[]).find((x:any)=>x.session_id===s.id);
  const pending=attendance.filter((r:any)=>r.session_id===s.id&&r.checked_in_at&&!r.checked_out_at&&[today,yesterday].includes(r.attendance_date)).sort((x:any,y:any)=>y.attendance_date.localeCompare(x.attendance_date))[0];
  const todayRecord=attendance.find((r:any)=>r.session_id===s.id&&r.attendance_date===today);
  let action:'check_in'|'check_out'|null=null;
  let note='Not scheduled today';
  if(pending){action='check_out';note='Open check-in — complete your checkout.';}
  else if(todayRecord){note='Recorded today · '+todayRecord.status;}
  else if(schedule){action='check_in';note='Scheduled today';}
  return [{id:s.id,name:s.name,startTime:schedule?.start_time||'—',endTime:schedule?.end_time||'—',action,note}];
 });
 const pendingRequests=(requestsResult.data||[]).filter((r:any)=>r.status==='pending').length;
 return <>
  <div className="intern-welcome"><div><p className="subtle" style={{margin:'0 0 5px',fontSize:12}}>{new Date(today+'T12:00:00+07:00').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Phnom_Penh'})}</p><h1 className="page-title">Welcome back, {intern.full_name.split(' ')[0]}</h1><p className="subtle" style={{margin:'7px 0 0'}}>Your personal attendance overview and work sessions.</p></div><span className="pill pill-green"><CheckCircle2 size={12} style={{marginRight:4}}/>Active intern</span></div>
  <div className="grid-stats" style={{marginTop:22}}>
   <div className="card"><div className="subtle" style={{display:'flex',alignItems:'center',gap:7}}><CalendarDays size={15}/>Attendance records</div><div className="stat-value">{attendance.length}</div><div className="subtle" style={{fontSize:11}}>Latest 90 records</div></div>
   <div className="card"><div className="subtle" style={{display:'flex',alignItems:'center',gap:7}}><CheckCircle2 size={15}/>Attended</div><div className="stat-value">{present}</div><div className="subtle" style={{fontSize:11}}>Present, late or completed</div></div>
   <div className="card"><div className="subtle" style={{display:'flex',alignItems:'center',gap:7}}><Clock3 size={15}/>Late arrivals</div><div className="stat-value">{late}</div><div className="subtle" style={{fontSize:11}}>Recorded late check-ins</div></div>
   <div className="card"><div className="subtle" style={{display:'flex',alignItems:'center',gap:7}}><Percent size={15}/>Attendance rate</div><div className="stat-value">{rate}%</div><div className="subtle" style={{fontSize:11}}>Based on loaded records</div></div>
  </div>
  <div className="intern-dashboard-grid" style={{marginTop:18}}>
   <InternAttendanceActions sessions={sessions}/>
   <section className="card"><div style={{display:'flex',justifyContent:'space-between',gap:8,alignItems:'center'}}><div style={{fontWeight:750}}>Attendance trend</div><span className="pill pill-blue">7 days</span></div><p className="subtle" style={{fontSize:12}}>Your completed attendance by day.</p><AttendanceMiniChart values={trend} labels={trendLabels}/><div style={{display:'flex',gap:8,marginTop:12,flexWrap:'wrap'}}><Link className="btn btn-secondary" href="/intern/history" style={{fontSize:12}}>View history <ArrowUpRight size={13}/></Link><Link className="btn btn-secondary" href="/intern/requests" style={{fontSize:12}}>Leave requests {pendingRequests?'('+pendingRequests+' pending)':''}</Link></div></section>
  </div>
  <section className="card" style={{marginTop:18}}><div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:10,marginBottom:12}}><div style={{fontWeight:750}}>Recent attendance</div><Link href="/intern/history" className="subtle" style={{fontSize:12}}>Full history <ArrowUpRight size={13} style={{display:'inline',verticalAlign:'-2px'}}/></Link></div><div className="table-wrap"><table><thead><tr><th>Date</th><th>Session</th><th>Check in</th><th>Check out</th><th>Status</th></tr></thead><tbody>{attendance.slice(0,6).map((r:any)=><tr key={r.id}><td>{dateLabel(r.attendance_date)}</td><td>{Array.isArray(r.sessions)?r.sessions[0]?.name:r.sessions?.name||'—'}</td><td>{r.checked_in_at?new Date(r.checked_in_at).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Phnom_Penh'}):'—'}</td><td>{r.checked_out_at?new Date(r.checked_out_at).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Phnom_Penh'}):'—'}</td><td><span className={'pill '+(['present','late','completed'].includes(r.status)?'pill-green':r.status==='absent'?'pill-red':'pill-amber')}>{r.status}</span></td></tr>)}</tbody></table>{!attendance.length&&<div className="subtle" style={{padding:24,textAlign:'center'}}>No attendance has been recorded yet.</div>}</div></section>
 </>;
}
