'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {Clock3,LoaderCircle,LogIn,LogOut,MapPin,ShieldCheck} from 'lucide-react';
type InternSession={id:string;name:string;startTime:string;endTime:string;action:'check_in'|'check_out'|null;note:string};
export function InternAttendanceActions({sessions}:{sessions:InternSession[]}) {
 const router=useRouter();
 const [busy,setBusy]=useState('');
 const [message,setMessage]=useState<{kind:'success'|'error';text:string;time?:string}|null>(null);
 async function record(session:InternSession) {
  if(!session.action||busy)return;
  setBusy(session.id);setMessage(null);
  try {
   if(!navigator.geolocation)throw new Error('This browser does not support GPS location.');
   const position=await new Promise<GeolocationPosition>((resolve,reject)=>navigator.geolocation.getCurrentPosition(resolve,()=>reject(new Error('Location permission was denied or GPS is unavailable. Allow location access and retry.')),{enableHighAccuracy:true,timeout:18000,maximumAge:0}));
   const latitude=position.coords.latitude,longitude=position.coords.longitude,accuracy=position.coords.accuracy;
   if(accuracy>100)throw new Error('GPS accuracy is ±'+Math.round(accuracy)+' m. Move somewhere with a clearer signal and retry.');
   const response=await fetch('/api/intern/attendance',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sessionId:session.id,action:session.action,latitude,longitude,accuracy})});
   const result=await response.json();
   if(!response.ok)throw new Error(result.error||'Attendance could not be recorded.');
   setMessage({kind:'success',text:session.action==='check_in'?'Check-in recorded successfully.':'Check-out recorded successfully.',time:result.recordedAt});
   router.refresh();
  }catch(error){setMessage({kind:'error',text:error instanceof Error?error.message:'Something went wrong. Please try again.'});}
  finally{setBusy('');}
 }
 return <section className="card" style={{display:'grid',gap:14}}>
  <div style={{display:'flex',justifyContent:'space-between',gap:10,alignItems:'flex-start'}}><div><div style={{fontWeight:750,fontSize:16}}>Today's attendance</div><p className="subtle" style={{fontSize:12,margin:'5px 0 0'}}>Your assigned sessions and available attendance actions.</p></div><span className="pill pill-blue"><MapPin size={11} style={{marginRight:4}}/>1 km office area</span></div>
  {!sessions.length?<div className="notice notice-info">No active sessions are assigned to your account. Contact an administrator.</div>:<div style={{display:'grid',gap:10}}>{sessions.map(session=><div key={session.id} className="intern-session-row">
   <div><div style={{fontWeight:750}}>{session.name}</div><div className="subtle" style={{fontSize:12,marginTop:4}}><Clock3 size={12} style={{display:'inline',verticalAlign:'-2px',marginRight:4}}/>{session.startTime.slice(0,5)} – {session.endTime.slice(0,5)}</div><div className="subtle" style={{fontSize:11,marginTop:4}}>{session.note}</div></div>
   <button className={session.action==='check_out'?'btn btn-primary':'btn btn-secondary'} disabled={!session.action||!!busy} onClick={()=>record(session)} style={{minWidth:142}}>
    {busy===session.id?<LoaderCircle size={15} className="animate-spin"/>:session.action==='check_out'?<LogOut size={15}/>:session.action==='check_in'?<LogIn size={15}/>:<ShieldCheck size={15}/>}
    {busy===session.id?'Saving…':session.action==='check_out'?'Check out':session.action==='check_in'?'Check in':'Completed'}
   </button>
  </div>)}</div>}
  {message&&<div className={message.kind==='success'?'notice notice-success':'notice notice-error'} role="status">{message.text}{message.time&&<div style={{fontSize:11,marginTop:4}}>Cambodia time: {new Date(message.time).toLocaleString('en-GB',{timeZone:'Asia/Phnom_Penh'})}</div>}</div>}
  <p className="subtle" style={{fontSize:11,margin:0}}>Location is requested only when you press Check in or Check out. The server independently validates the 1 km geofence and attendance state.</p>
 </section>;
}
