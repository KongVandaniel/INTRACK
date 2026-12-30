import {createClient} from '@/lib/supabase/server';
import {createIntern,toggleIntern,saveAssignments,saveInternEmail} from '@/app/admin/actions';
import {UserPlus,Users,Mail,Save} from 'lucide-react';
export const dynamic='force-dynamic';
const pageErrors:Record<string,string>={
 'role-conflict':'This Google account already has active Administrator access. Deactivate that administrator account before activating it as an intern.',
 'invalid-email':'Enter a valid email address before saving.',
 'email-save-failed':'The email address could not be saved. Check that it is not already assigned to another intern.',
};
export default async function InternsPage({searchParams}:{searchParams:Promise<{error?:string;success?:string}>}){
 const params=await searchParams;
 const db=await createClient();
 const [internResult,sessionResult,assignmentResult]=await Promise.all([
  db.from('interns').select('id,full_name,intern_code,email,active,auth_user_id').order('full_name'),
  db.from('sessions').select('*').order('sort_order'),
  db.from('intern_session_assignments').select('intern_id,session_id').eq('active',true)
 ]);
 const interns=internResult.data||[];const sessions=sessionResult.data||[];const assigned=new Map<string,string[]>();
 (assignmentResult.data||[]).forEach((a:any)=>assigned.set(a.intern_id,[...(assigned.get(a.intern_id)||[]),a.session_id]));
 const activeCount=interns.filter((i:any)=>i.active).length;
 return <>
  <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-end',gap:12,marginBottom:22,flexWrap:'wrap'}}><div><h1 className="page-title">Interns</h1><p className="subtle" style={{marginTop:6}}>Manage intern records, Google identities and session assignments.</p></div><span className="pill pill-blue">{activeCount} / 20 active</span></div>
  {params.error&&<div className="notice notice-error" style={{marginBottom:16}}>{pageErrors[params.error]||'The intern account could not be updated.'}</div>}
  {params.success==='email-saved'&&<div className="notice notice-success" style={{marginBottom:16}}>The intern email address was updated.</div>}
  <div className="admin-grid"><section className="card"><div style={{fontWeight:700,marginBottom:16,display:'flex',gap:8,alignItems:'center'}}><UserPlus size={17}/> Add an intern</div>
   <form action={createIntern} style={{display:'grid',gap:13}}>
    <div><label className="label">Full name</label><input className="field" name="full_name" required placeholder="e.g. Dara Sok"/></div>
    <div><label className="label">Google account email</label><input className="field" name="email" type="email" required placeholder="intern@gmail.com"/></div>
    <div><label className="label">Intern ID (optional)</label><input className="field" name="intern_code" placeholder="e.g. INT-001"/></div>
    <div><label className="label">Assign sessions</label><div style={{display:'grid',gap:8}}>{sessions.map((s:any)=><label key={s.id} style={{display:'flex',alignItems:'center',gap:9,fontSize:13}}><input type="checkbox" name="session_ids" value={s.id}/>{s.name}</label>)}</div></div>
    <button className="btn btn-primary" disabled={activeCount>=20}><UserPlus size={15}/> Add intern</button>
    {activeCount>=20&&<p className="subtle" style={{fontSize:11,margin:0}}>Deactivate an intern before adding another. Historical accounts remain preserved.</p>}
   </form></section>
   <section className="card"><div style={{fontWeight:700,marginBottom:8,display:'flex',gap:8,alignItems:'center'}}><Users size={17}/> Google account lifecycle</div><p className="subtle" style={{fontSize:12}}>Pre-register each intern's Gmail address. When the intern signs in with Google, INTRACK links the verified identity to the matching active intern record.</p><div className="notice notice-info" style={{fontSize:12}}>Deactivation blocks INTRACK access and attendance actions while preserving attendance history and the Google identity. Only one active role (Administrator or Intern) is allowed per Google account.</div></section>
  </div>
  <section style={{marginTop:20}}><div style={{fontWeight:700,marginBottom:12}}>Intern directory</div><div className="table-wrap"><table><thead><tr><th>Intern</th><th>Google account</th><th>Session assignments</th><th>Status</th><th>Manage</th></tr></thead><tbody>{interns.map((i:any)=><tr key={i.id}>
   <td><div style={{fontWeight:700}}>{i.full_name}</div><div className="subtle" style={{fontSize:11}}>{i.intern_code||'No ID assigned'}</div></td>
   <td><div style={{display:'flex',gap:5,alignItems:'center',minWidth:250,flexWrap:'wrap'}}>
    <form action={saveInternEmail} style={{display:'flex',gap:5,alignItems:'center',flex:'1 1 190px',minWidth:190}}><input type="hidden" name="id" value={i.id}/><input className="field" name="email" type="email" defaultValue={i.email||''} placeholder="intern@gmail.com" required style={{fontSize:11,padding:'7px 8px',minWidth:0}}/><button type="submit" className="btn btn-secondary" title="Save email address" aria-label="Save email address" style={{padding:'7px 8px',fontSize:10}}><Save size={12}/></button></form>
    {i.email?<a className="btn btn-secondary" href={'https://mail.google.com/mail/?view=cm&fs=1&to='+encodeURIComponent(i.email)} target="_blank" rel="noopener noreferrer" title={'Email '+i.full_name} aria-label={'Email '+i.full_name} style={{padding:'7px 8px'}}><Mail size={13}/></a>:<span className="btn btn-secondary" aria-disabled="true" title="Add an email address to contact this intern" style={{padding:'7px 8px',opacity:.45,cursor:'not-allowed'}}><Mail size={13}/></span>}
   </div><div className="subtle" style={{fontSize:10,marginTop:4}}>{i.auth_user_id?'Google identity linked':'Awaiting first Google sign-in'}</div></td>
   <td><form action={saveAssignments} style={{display:'flex',gap:10,flexWrap:'wrap',alignItems:'center'}}><input type="hidden" name="intern_id" value={i.id}/>{sessions.map((s:any)=><label key={s.id} style={{display:'flex',gap:4,alignItems:'center',fontSize:11}}><input type="checkbox" name="session_ids" value={s.id} defaultChecked={(assigned.get(i.id)||[]).includes(s.id)}/>{s.name}</label>)}<button className="btn btn-secondary" style={{padding:'5px 9px',fontSize:11}}>Save</button></form></td>
   <td><span className={'pill '+(i.active?'pill-green':'pill-gray')}>{i.active?'Active':'Inactive'}</span></td>
   <td><form action={toggleIntern}><input type="hidden" name="id" value={i.id}/><input type="hidden" name="active" value={String(i.active)}/><button className={'btn '+(i.active?'btn-danger':'btn-secondary')} style={{padding:'6px 10px',fontSize:11}}>{i.active?'Deactivate':'Reactivate'}</button></form></td>
  </tr>)}</tbody></table>{!interns.length&&<div className="subtle" style={{padding:25,textAlign:'center'}}>No interns yet. Add your first intern above.</div>}</div></section>
 </>;
}
