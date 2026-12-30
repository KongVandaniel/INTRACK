import Link from 'next/link';
import {AlertTriangle,CheckCircle2} from 'lucide-react';
import {createClient} from '@/lib/supabase/server';
import {todayLocal,formatTime} from '@/lib/utils';

export const dynamic='force-dynamic';

export default async function AttendanceExceptionsPage(){
 const db=await createClient();
 const today=todayLocal();
 const {error:finalizeError}=await db.rpc('finalize_attendance_for_date',{p_date:today});
 const {data:records,error:recordsError}=await db
  .from('attendance')
  .select('id,intern_id,session_id,attendance_date,checked_in_at,checked_out_at,status,interns(full_name,intern_code),sessions(name)')
  .eq('attendance_date',today)
  .order('checked_in_at',{ascending:true});
 const exceptions=(records||[]).filter((record:any)=>['late','incomplete','absent'].includes(record.status));
 const late=exceptions.filter((record:any)=>record.status==='late').length;
 const missingCheckout=exceptions.filter((record:any)=>record.status==='incomplete').length;
 const noCheckIn=exceptions.filter((record:any)=>record.status==='absent').length;
 const errorMessage=recordsError?'Attendance records could not be loaded. Refresh the page or check the database connection.':finalizeError?'Automatic attendance finalization could not be refreshed. The list may be missing sessions that ended recently.':null;

 return <>
  <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-end',gap:12,marginBottom:22,flexWrap:'wrap'}}>
   <div><h1 className="page-title">Attendance exceptions</h1><p className="subtle" style={{marginTop:7}}>Review late arrivals, missed check-outs and sessions with no check-in for {today}.</p></div>
   <Link href="/admin/attendance" className="btn btn-secondary">All attendance</Link>
  </div>
  {errorMessage&&<div className="notice notice-error" style={{marginBottom:16}}>{errorMessage}</div>}
  <div className="grid-stats">
   <div className="card"><div className="subtle" style={{fontSize:12}}>Late arrivals</div><div className="stat-value" style={{marginTop:8}}>{late}</div><div className="subtle" style={{fontSize:11,marginTop:5}}>Beyond the configured grace period</div></div>
   <div className="card"><div className="subtle" style={{fontSize:12}}>Missing check-outs</div><div className="stat-value" style={{marginTop:8}}>{missingCheckout}</div><div className="subtle" style={{fontSize:11,marginTop:5}}>Session ended without a checkout</div></div>
   <div className="card"><div className="subtle" style={{fontSize:12}}>No check-in</div><div className="stat-value" style={{marginTop:8}}>{noCheckIn}</div><div className="subtle" style={{fontSize:11,marginTop:5}}>No attendance recorded by session end</div></div>
   <div className="card"><div className="subtle" style={{fontSize:12}}>Total exceptions</div><div className="stat-value" style={{marginTop:8}}>{exceptions.length}</div><div className="subtle" style={{fontSize:11,marginTop:5}}>Records requiring review</div></div>
  </div>
  <section className="card" style={{marginTop:18}}>
   <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,marginBottom:14,flexWrap:'wrap'}}>
    <div><div style={{fontWeight:750}}>Needs attention</div><p className="subtle" style={{fontSize:12,margin:'5px 0 0'}}>Each row links to its attendance record and correction history.</p></div>
    <span className={'pill '+(exceptions.length?'pill-amber':'pill-green')}>{exceptions.length?exceptions.length+' to review':'All clear'}</span>
   </div>
   {exceptions.length===0?(
    <div style={{padding:'34px 12px',textAlign:'center'}}>
     <CheckCircle2 size={28} style={{margin:'0 auto 10px',color:'#16a34a'}}/>
     <div style={{fontWeight:700}}>No attendance exceptions today</div>
     <p className="subtle" style={{fontSize:12,margin:'6px 0 15px'}}>There are no late, incomplete or absent attendance records to review.</p>
     <Link href="/admin/attendance" className="btn btn-secondary">View attendance records</Link>
    </div>
   ):(
    <div className="table-wrap" style={{border:0}}>
     <table><thead><tr><th>Intern</th><th>Session</th><th>Issue</th><th>Check-in</th><th>Check-out</th><th>Review</th></tr></thead>
      <tbody>{exceptions.map((record:any)=>{
       const intern=Array.isArray(record.interns)?record.interns[0]:record.interns;
       const session=Array.isArray(record.sessions)?record.sessions[0]:record.sessions;
       const issue=record.status==='late'?'Late arrival':record.status==='incomplete'?'Missing check-out':'No check-in';
       const description=record.status==='late'?'Checked in after the configured grace period.':record.status==='incomplete'?'The session ended without a recorded check-out.':'No check-in was recorded by the end of this session.';
       const pill=record.status==='late'?'pill-amber':record.status==='incomplete'?'pill-blue':'pill-red';
       const reviewUrl='/admin/attendance?date='+today+'&intern='+record.intern_id;
       return <tr key={record.id}>
        <td><strong>{intern?.full_name||'Former intern'}</strong><div className="subtle" style={{fontSize:11}}>{intern?.intern_code||'—'}</div></td>
        <td>{session?.name||'—'}</td>
        <td><span className={'pill '+pill}>{issue}</span><div className="subtle" style={{fontSize:11,marginTop:4}}>{description}</div></td>
        <td>{formatTime(record.checked_in_at)}</td>
        <td>{formatTime(record.checked_out_at)}</td>
        <td><Link href={reviewUrl} className="btn btn-secondary" style={{padding:'6px 9px',fontSize:11}}>Review record</Link></td>
       </tr>;
      })}</tbody>
     </table>
    </div>
   )}
  </section>
  <div className="notice notice-info" style={{marginTop:16,fontSize:12,display:'flex',gap:8,alignItems:'flex-start'}}>
   <AlertTriangle size={16} style={{flex:'0 0 auto',marginTop:1}}/>
   <span>Sessions are only marked absent or incomplete after their configured end time. Approved leave is excluded from absence generation. Use the attendance record's correction tool to resolve an issue, and include a reason for every manual change.</span>
  </div>
 </>;
}
