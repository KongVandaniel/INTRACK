import {createClient} from '@/lib/supabase/server';
import {reviewLeaveRequest} from './actions';
export const dynamic='force-dynamic';
export default async function AdminLeavePage({searchParams}:{searchParams:Promise<{error?:string;success?:string}>}){
 const params=await searchParams;const db=await createClient();
 const {data:requests}=await db.from('leave_requests').select('id,intern_id,start_date,end_date,session_ids,reason,status,reviewed_at,decision_note,created_at,interns(full_name,intern_code),admins(display_name,email)').order('created_at',{ascending:false}).limit(200);
 const pending=(requests||[]).filter((r:any)=>r.status==='pending').length;
 return <><div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-end',gap:10,marginBottom:20,flexWrap:'wrap'}}><div><h1 className="page-title">Leave & permissions</h1><p className="subtle" style={{marginTop:7}}>Review intern requests and approve or reject time off.</p></div><span className="pill pill-amber">{pending} pending</span></div>
 {params.success&&<div className="notice notice-success" style={{marginBottom:14}}>The permission request has been reviewed.</div>}
 {params.error&&<div className="notice notice-error" style={{marginBottom:14}}>The request could not be reviewed. It may already have been processed.</div>}
 <div className="table-wrap"><table><thead><tr><th>Intern</th><th>Requested dates</th><th>Reason</th><th>Status</th><th>Decision</th></tr></thead><tbody>{(requests||[]).map((r:any)=>{
  const intern=Array.isArray(r.interns)?r.interns[0]:r.interns;
  const admin=Array.isArray(r.admins)?r.admins[0]:r.admins;
  return <tr key={r.id}><td><strong>{intern?.full_name||'Former intern'}</strong><div className="subtle" style={{fontSize:11}}>{intern?.intern_code||'—'}</div></td><td style={{whiteSpace:'nowrap'}}>{r.start_date}{r.end_date!==r.start_date?' – '+r.end_date:''}<div className="subtle" style={{fontSize:10}}>{r.session_ids?.length?(r.session_ids.length+' selected session(s)'):'All assigned sessions'}</div></td><td style={{maxWidth:280}}>{r.reason}</td><td><span className={'pill '+(r.status==='approved'?'pill-green':r.status==='rejected'?'pill-red':r.status==='pending'?'pill-amber':'pill-gray')}>{r.status}</span></td><td>{r.status==='pending'?<form action={reviewLeaveRequest} style={{display:'grid',gap:6,minWidth:165}}><input type="hidden" name="request_id" value={r.id}/><input className="field" name="decision_note" placeholder="Optional note" style={{fontSize:11,padding:7}}/><div style={{display:'flex',gap:5}}><button name="decision" value="approve" className="btn btn-primary" style={{fontSize:11,padding:'6px 9px'}}>Approve</button><button name="decision" value="reject" className="btn btn-danger" style={{fontSize:11,padding:'6px 9px'}}>Reject</button></div></form>:<div className="subtle" style={{fontSize:11}}>{admin?.display_name||admin?.email||'Reviewed'}<br/>{r.decision_note||'—'}</div>}</td></tr>;
 })}</tbody></table>{!requests?.length&&<div className="subtle" style={{padding:26,textAlign:'center'}}>No permission requests have been submitted.</div>}</div></>;
}
