import {createClient} from '@/lib/supabase/server';
import {requireIntern} from '@/lib/auth';
import {submitLeaveRequest,cancelLeaveRequest} from '@/app/intern/actions';
export const dynamic='force-dynamic';
export default async function InternRequestsPage({searchParams}:{searchParams:Promise<{error?:string;success?:string}>}){
 const {intern}=await requireIntern();const params=await searchParams;const db=await createClient();
 const [requestResult,assignmentResult]=await Promise.all([
  db.from('leave_requests').select('id,start_date,end_date,session_ids,reason,status,reviewed_at,decision_note').eq('intern_id',intern.id).order('created_at',{ascending:false}),
  db.from('intern_session_assignments').select('session_id,sessions(id,name)').eq('intern_id',intern.id).eq('active',true)
 ]);
 const sessionOptions=(assignmentResult.data||[]).flatMap((a:any)=>{const s=Array.isArray(a.sessions)?a.sessions[0]:a.sessions;return s?[s]:[];});
 return <><h1 className="page-title">Leave & permissions</h1><p className="subtle" style={{marginTop:7,marginBottom:22}}>Request a day off or permission for selected sessions. An administrator must approve it.</p>
 {params.success&&<div className="notice notice-success" style={{marginBottom:15}}>{params.success==='submitted'?'Your permission request has been submitted.':'Your pending request was cancelled.'}</div>}
 {params.error&&<div className="notice notice-error" style={{marginBottom:15}}>The request could not be processed. Refresh and try again.</div>}
 <section className="card" style={{maxWidth:760}}><div style={{fontWeight:750,marginBottom:14}}>New permission request</div><form action={submitLeaveRequest} style={{display:'grid',gap:13}}>
  <div className="leave-date-grid"><div><label className="label">Start date</label><input className="field" type="date" name="start_date" required/></div><div><label className="label">End date</label><input className="field" type="date" name="end_date" required/></div></div>
  <div><label className="label">Sessions affected</label><p className="subtle" style={{fontSize:11,marginTop:-2}}>Leave all unchecked to request every assigned session on the selected dates.</p><div style={{display:'flex',gap:13,flexWrap:'wrap'}}>{sessionOptions.map((s:any)=><label key={s.id} style={{display:'flex',alignItems:'center',gap:6,fontSize:12}}><input type="checkbox" name="session_ids" value={s.id}/>{s.name}</label>)}</div></div>
  <div><label className="label">Reason</label><textarea className="field" name="reason" rows={3} required minLength={5} maxLength={1000} placeholder="Explain why you need permission…"/></div>
  <button className="btn btn-primary" style={{justifySelf:'start'}}>Submit for approval</button>
 </form></section>
 <section style={{marginTop:24}}><h2 style={{fontSize:16,margin:'0 0 12px'}}>My requests</h2><div className="table-wrap"><table><thead><tr><th>Dates</th><th>Reason</th><th>Status</th><th>Decision</th><th/></tr></thead><tbody>{(requestResult.data||[]).map((r:any)=><tr key={r.id}><td>{r.start_date===r.end_date?r.start_date:r.start_date+' – '+r.end_date}</td><td style={{maxWidth:300}}>{r.reason}</td><td><span className={'pill '+(r.status==='approved'?'pill-green':r.status==='rejected'?'pill-red':r.status==='pending'?'pill-amber':'pill-gray')}>{r.status}</span></td><td>{r.decision_note||'—'}</td><td>{r.status==='pending'&&<form action={cancelLeaveRequest}><input type="hidden" name="request_id" value={r.id}/><button className="btn btn-secondary" style={{fontSize:11,padding:'6px 9px'}}>Cancel</button></form>}</td></tr>)}</tbody></table>{!requestResult.data?.length&&<div className="subtle" style={{padding:24,textAlign:'center'}}>You have not submitted any requests.</div>}</div></section></>;
}
