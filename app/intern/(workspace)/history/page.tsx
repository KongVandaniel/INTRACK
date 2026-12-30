import {createClient} from '@/lib/supabase/server';
import {requireIntern} from '@/lib/auth';
export const dynamic='force-dynamic';
export default async function InternHistoryPage(){
 const {intern}=await requireIntern();const db=await createClient();
 const {data:rows}=await db.from('attendance').select('id,attendance_date,status,checked_in_at,checked_out_at,sessions(name)').eq('intern_id',intern.id).order('attendance_date',{ascending:false}).limit(500);
 return <><h1 className="page-title">Attendance history</h1><p className="subtle" style={{marginTop:7,marginBottom:20}}>A read-only record of your attendance sessions.</p>
 <section className="card" style={{marginBottom:16}}><div style={{fontWeight:700}}>Attendance records</div><p className="subtle" style={{fontSize:12,marginBottom:0}}>{rows?.length||0} records available. Contact an administrator if a record needs correction.</p></section>
 <div className="table-wrap"><table><thead><tr><th>Date</th><th>Session</th><th>Check in</th><th>Check out</th><th>Status</th></tr></thead><tbody>{(rows||[]).map((r:any)=><tr key={r.id}><td>{new Date(r.attendance_date+'T12:00:00+07:00').toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric',timeZone:'Asia/Phnom_Penh'})}</td><td>{Array.isArray(r.sessions)?r.sessions[0]?.name:r.sessions?.name||'—'}</td><td>{r.checked_in_at?new Date(r.checked_in_at).toLocaleString('en-GB',{timeZone:'Asia/Phnom_Penh'}):'—'}</td><td>{r.checked_out_at?new Date(r.checked_out_at).toLocaleString('en-GB',{timeZone:'Asia/Phnom_Penh'}):'—'}</td><td><span className={'pill '+(['present','late','completed'].includes(r.status)?'pill-green':r.status==='absent'?'pill-red':'pill-amber')}>{r.status}</span></td></tr>)}</tbody></table>{!rows?.length&&<div className="subtle" style={{padding:24,textAlign:'center'}}>No attendance records are available.</div>}</div></>;
}
