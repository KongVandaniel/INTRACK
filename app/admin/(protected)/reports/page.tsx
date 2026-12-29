import {createClient} from '@/lib/supabase/server';
import {todayLocal} from '@/lib/utils';
import {AttendanceMiniChart} from '@/components/attendance-mini-chart';
export const dynamic='force-dynamic';
export default async function ReportsPage(){
 const db=await createClient();const today=todayLocal();
 const {data:rows}=await db.from('attendance').select('attendance_date,status,checked_in_at,checked_out_at,interns(full_name,intern_code),sessions(name)').order('attendance_date',{ascending:false}).limit(1000);
 const records=rows||[];
 const attended=records.filter((r:any)=>['present','late','completed'].includes(r.status)).length;
 const late=records.filter((r:any)=>r.status==='late').length;
 const absent=records.filter((r:any)=>r.status==='absent').length;
 const incomplete=records.filter((r:any)=>r.status==='incomplete').length;
 const recentDays=Array.from({length:7},(_,i)=>new Date(new Date(today+'T12:00:00+07:00').getTime()-(6-i)*86400000).toLocaleDateString('en-CA',{timeZone:'Asia/Phnom_Penh'}));
 const values=recentDays.map(date=>records.filter((r:any)=>r.attendance_date===date&&['present','late','completed'].includes(r.status)).length);
 const labels=recentDays.map(date=>new Date(date+'T12:00:00+07:00').toLocaleDateString('en-US',{weekday:'short',timeZone:'Asia/Phnom_Penh'}));
 const csv=['Date,Intern,Session,Check In,Check Out,Status',...records.map((r:any)=>[r.attendance_date,'"'+String(r.interns?.full_name||'').replaceAll('"','""')+'"','"'+String(r.sessions?.name||'').replaceAll('"','""')+'"',r.checked_in_at||'',r.checked_out_at||'',r.status].join(','))].join('\n');
 return <>
  <h1 className="page-title">Reports & analytics</h1><p className="subtle" style={{marginTop:7,marginBottom:22}}>Monitor attendance patterns and export the latest records.</p>
  <div className="grid-stats">
   <div className="card"><div className="subtle">Records loaded</div><div className="stat-value">{records.length}</div></div>
   <div className="card"><div className="subtle">Attended</div><div className="stat-value">{attended}</div></div>
   <div className="card"><div className="subtle">Late</div><div className="stat-value">{late}</div></div>
   <div className="card"><div className="subtle">Absent</div><div className="stat-value">{absent}</div></div>
  </div>
  <div className="admin-grid" style={{marginTop:18}}>
   <section className="card"><div style={{fontWeight:750}}>Attendance trend</div><p className="subtle" style={{fontSize:12}}>Completed or attended sessions per Cambodia-local day over the last week.</p><AttendanceMiniChart values={values} labels={labels}/></section>
   <section className="card"><div style={{fontWeight:750}}>Attendance status</div><p className="subtle" style={{fontSize:12}}>Distribution in the latest records loaded.</p><div style={{display:'grid',gap:12,marginTop:18}}>
    {[['Attended',attended,'#16a34a'],['Late',late,'#d97706'],['Absent',absent,'#dc2626'],['Incomplete',incomplete,'#64748b']].map(([name,value,color]:any)=><div key={name}><div style={{display:'flex',justifyContent:'space-between',fontSize:12,marginBottom:5}}><span>{name}</span><strong>{value}</strong></div><div style={{height:8,borderRadius:99,background:'#f1f5f9',overflow:'hidden'}}><div style={{height:8,width:records.length?((Number(value)/records.length)*100)+'%':'0%',background:color,borderRadius:99}}/></div></div>)}
   </div></section>
  </div>
  <section className="card" style={{marginTop:20}}><div style={{fontWeight:700}}>Export attendance data</div><p className="subtle" style={{fontSize:12}}>Download up to the latest 1,000 attendance records as CSV. Open the file in Excel or Google Sheets.</p><a className="btn btn-primary" href={`data:text/csv;charset=utf-8,${encodeURIComponent(csv)}`} download={`intrack-attendance-${today}.csv`}>Download CSV report</a></section>
 </>;
}
