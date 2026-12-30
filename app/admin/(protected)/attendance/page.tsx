import {createClient} from '@/lib/supabase/server';
import {correctAttendance} from '@/app/admin/actions';
import {todayLocal,formatDate,formatTime} from '@/lib/utils';

function datetimeLocalCambodia(value:string) {
  const parts=new Intl.DateTimeFormat('en-CA',{
    timeZone:'Asia/Phnom_Penh',year:'numeric',month:'2-digit',day:'2-digit',
    hour:'2-digit',minute:'2-digit',hourCycle:'h23',
  }).formatToParts(new Date(value));
  const part=(type:string)=>parts.find(item=>item.type===type)?.value??'';
  return `${part('year')}-${part('month')}-${part('day')}T${part('hour')}:${part('minute')}`;
}

export const dynamic='force-dynamic';

export default async function AttendancePage({
  searchParams,
}:{
  searchParams:Promise<{date?:string;intern?:string}>;
}) {
  const params=await searchParams;
  const selected=params.date||todayLocal();
  const db=await createClient();
  const [{data:interns},{data:records}]=await Promise.all([
    db.from('interns').select('id,full_name,intern_code,active').order('full_name'),
    (async()=>{
      let query=db.from('attendance').select('*,interns(full_name,intern_code),sessions(name)').eq('attendance_date',selected).order('checked_in_at',{ascending:true});
      if(params.intern)query=query.eq('intern_id',params.intern);
      return await query;
    })(),
  ]);
  const ids=(records||[]).map((record:any)=>record.id);
  const {data:audit}=ids.length
    ?await db.from('attendance_audit').select('attendance_id,reason,created_at,before_data,after_data,admins(display_name,email)').in('attendance_id',ids).order('created_at',{ascending:false})
    :{data:[] as any[]};
  const history=new Map<string,any[]>();
  (audit||[]).forEach((record:any)=>history.set(record.attendance_id,[...(history.get(record.attendance_id)||[]),record]));

  return (
    <>
      <h1 className="page-title">Attendance records</h1>
      <p className="subtle" style={{marginTop:7,marginBottom:20}}>Review daily check-ins, check-outs and attendance status. Historical dates are read-only unless an Administrator submits a reasoned correction.</p>
      <form method="get" style={{display:'flex',gap:10,alignItems:'end',marginBottom:18,flexWrap:'wrap'}}>
        <div><label className="label" htmlFor="attendance-date">Attendance date</label><input id="attendance-date" className="field" type="date" name="date" defaultValue={selected}/></div>
        <div style={{minWidth:240,flex:'1 1 240px'}}>
          <label className="label" htmlFor="attendance-intern-filter">Intern</label>
          <select id="attendance-intern-filter" className="field" name="intern" defaultValue={params.intern||''}>
            <option value="">All interns</option>
            {(interns||[]).map((intern:any)=><option key={intern.id} value={intern.id}>{intern.full_name}{intern.intern_code?' · '+intern.intern_code:''}{!intern.active?' · Inactive':''}</option>)}
          </select>
        </div>
        <button className="btn btn-primary">Apply filters</button>
      </form>

      <div className="table-wrap">
        <table>
          <thead><tr><th>Intern</th><th>Session</th><th>Check-in</th><th>Check-out</th><th>Status</th><th>Manage</th></tr></thead>
          <tbody>
            {(records||[]).map((record:any)=>(
              <tr key={record.id}>
                <td><strong>{record.interns?.full_name}</strong><div className="subtle" style={{fontSize:11}}>{record.interns?.intern_code||''}</div></td>
                <td>{record.sessions?.name}</td>
                <td>{formatTime(record.checked_in_at)}</td>
                <td>{formatTime(record.checked_out_at)}</td>
                <td><span className={`pill ${record.status==='late'?'pill-amber':record.status==='incomplete'?'pill-blue':record.status==='absent'?'pill-red':'pill-green'}`}>{record.status}</span></td>
                <td>
                  <details>
                    <summary style={{cursor:'pointer',color:'#2563eb',fontSize:12,fontWeight:700}}>Edit / history</summary>
                    <div style={{minWidth:250,display:'grid',gap:7,paddingTop:10}}>
                      <form action={correctAttendance} style={{display:'grid',gap:7}}>
                        <input type="hidden" name="attendance_id" value={record.id}/>
                        <label className="label">Check-in timestamp</label>
                        <input className="field" name="checked_in_at" type="datetime-local" defaultValue={record.checked_in_at?datetimeLocalCambodia(record.checked_in_at):''}/>
                        <label className="label">Check-out timestamp</label>
                        <input className="field" name="checked_out_at" type="datetime-local" defaultValue={record.checked_out_at?datetimeLocalCambodia(record.checked_out_at):''}/>
                        <label className="label">Status</label>
                        <select className="field" name="status" defaultValue={record.status}>
                          <option value="present">Present</option><option value="late">Late</option><option value="completed">Completed</option><option value="incomplete">Incomplete</option><option value="excused">Excused</option><option value="absent">Absent</option>
                        </select>
                        <label className="label">Reason (required)</label>
                        <input className="field" name="reason" required placeholder="Explain this correction"/>
                        <button className="btn btn-primary">Save correction</button>
                      </form>
                      {(history.get(record.id)||[]).length>0&&(
                        <div style={{borderTop:'1px solid var(--line)',paddingTop:9,marginTop:5}}>
                          <strong style={{fontSize:12}}>Change history</strong>
                          {(history.get(record.id)||[]).map((item:any,index:number)=>(
                            <div key={index} style={{fontSize:11,background:'#f8fafc',borderRadius:8,padding:9,marginTop:7}}>
                              <strong>{item.admins?.display_name||item.admins?.email||'Administrator'}</strong>
                              <div className="subtle">{new Date(item.created_at).toLocaleString('en-GB',{timeZone:'Asia/Phnom_Penh'})}</div>
                              <div style={{marginTop:4}}>Reason: {item.reason}</div>
                              <div style={{marginTop:4,color:'#475569'}}>Status: {item.before_data?.status||'—'} → {item.after_data?.status||'—'}</div>
                              <div style={{color:'#475569'}}>Check-in: {item.before_data?.checked_in_at?formatTime(item.before_data.checked_in_at):'—'} → {item.after_data?.checked_in_at?formatTime(item.after_data.checked_in_at):'—'}</div>
                              <div style={{color:'#475569'}}>Check-out: {item.before_data?.checked_out_at?formatTime(item.before_data.checked_out_at):'—'} → {item.after_data?.checked_out_at?formatTime(item.after_data.checked_out_at):'—'}</div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </details>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {(!records||records.length===0)&&<div className="subtle" style={{padding:30,textAlign:'center'}}>No attendance records for {formatDate(selected)}{params.intern?' for the selected intern':''}.</div>}
      </div>
    </>
  );
}
