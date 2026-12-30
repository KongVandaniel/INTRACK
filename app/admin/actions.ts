'use server';
import {revalidatePath} from 'next/cache';
import {redirect} from 'next/navigation';
import {requireAdmin} from '@/lib/auth';
import {createClient} from '@/lib/supabase/server';

const validWorkEmail=(value:string)=>value.length<=320&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

export async function createIntern(formData:FormData){
 const {admin}=await requireAdmin();const db=await createClient();
 const {count}=await db.from('interns').select('*',{count:'exact',head:true}).eq('active',true);
 if((count||0)>=20)throw new Error('INTRACK supports a maximum of 20 active interns.');
 const name=String(formData.get('full_name')||'').trim();
 const email=String(formData.get('email')||'').trim().toLowerCase();
 const code=String(formData.get('intern_code')||'').trim();
 if(!name)throw new Error('Intern name is required.');
 if(!validWorkEmail(email))throw new Error('A valid intern Gmail address is required.');
 const {data,error}=await db.from('interns').insert({full_name:name,email,intern_code:code||null,active:true,created_by:admin.id}).select('id').single();
 if(error){
  if(error.code==='P0001'&&/active administrator account/i.test(error.message))redirect('/admin/interns?error=role-conflict');
  throw new Error(error.message);
 }
 const sessions=formData.getAll('session_ids').map(String);
 if(sessions.length){const {error:assignError}=await db.from('intern_session_assignments').insert(sessions.map(session_id=>({intern_id:data.id,session_id,active:true})));if(assignError)throw new Error(assignError.message);}
 revalidatePath('/admin/interns');revalidatePath('/attendance');
}
export async function saveInternEmail(formData:FormData){
 await requireAdmin();const db=await createClient();
 const id=String(formData.get('id')||'');const email=String(formData.get('email')||'').trim().toLowerCase();
 if(!id||!validWorkEmail(email))redirect('/admin/interns?error=invalid-email');
 const {error}=await db.from('interns').update({email}).eq('id',id);
 if(error){
  if(error.code==='P0001'&&/active administrator account/i.test(error.message))redirect('/admin/interns?error=role-conflict');
  redirect('/admin/interns?error=email-save-failed');
 }
 revalidatePath('/admin/interns');revalidatePath('/attendance');
 redirect('/admin/interns?success=email-saved');
}
export async function toggleIntern(formData:FormData){
 await requireAdmin();
 const db=await createClient();
 const id=String(formData.get('id')||'');
 const currentActive=String(formData.get('active'))==='true';
 if(!id)throw new Error('An intern record is required.');
 const {data,error}=await db.functions.invoke('manage-intern-account',{body:{internId:id,active:!currentActive}});
 if(error)throw new Error('Could not update the intern login. '+error.message);
 if(data?.code==='active-role-conflict')redirect('/admin/interns?error=role-conflict');
 if(!data?.ok)throw new Error(data?.error||'Could not update the intern access status.');
 revalidatePath('/admin/interns');revalidatePath('/admin');revalidatePath('/intern');
}
export async function saveAssignments(formData:FormData){
 await requireAdmin();const db=await createClient();
 const internId=String(formData.get('intern_id')||'');const ids=formData.getAll('session_ids').map(String);
 const {error:off}=await db.from('intern_session_assignments').update({active:false}).eq('intern_id',internId);
 if(off)throw new Error(off.message);
 if(ids.length){const {error}=await db.from('intern_session_assignments').upsert(ids.map(session_id=>({intern_id:internId,session_id,active:true})),{onConflict:'intern_id,session_id'});if(error)throw new Error(error.message);}
 revalidatePath('/admin/interns');revalidatePath('/intern');
}
export async function saveSchedule(formData:FormData){
 await requireAdmin();const db=await createClient();
 const session_id=String(formData.get('session_id'));const day_of_week=Number(formData.get('day_of_week'));const start_time=String(formData.get('start_time'));const end_time=String(formData.get('end_time'));const grace_minutes=Number(formData.get('grace_minutes')||10);const active=formData.get('active')==='on';
 const {error}=await db.from('session_schedules').upsert({session_id,day_of_week,start_time,end_time,grace_minutes,active},{onConflict:'session_id,day_of_week'});
 if(error)throw new Error(error.message);revalidatePath('/admin/schedules');revalidatePath('/intern');
}
export async function saveLocation(formData:FormData){
 await requireAdmin();const db=await createClient();
 const location_name=String(formData.get('location_name')||'Main Office').trim();const latitude=Number(formData.get('latitude'));const longitude=Number(formData.get('longitude'));
 if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>90||Math.abs(longitude)>180)throw new Error('Select a valid point on the office map.');
 const {error}=await db.rpc('set_office_location',{p_location_name:location_name,p_latitude:latitude,p_longitude:longitude});
 if(error)throw new Error(error.message);revalidatePath('/admin/location');
}
export async function correctAttendance(formData:FormData){
 const db=await createClient();await requireAdmin();
 const id=String(formData.get('attendance_id'));const reason=String(formData.get('reason')||'').trim();
 if(!reason)throw new Error('A correction reason is required.');
 const {data:before,error:readError}=await db.from('attendance').select('*').eq('id',id).single();
 if(readError)throw new Error(readError.message);
 const checkedIn=String(formData.get('checked_in_at')||'')||null;const checkedOut=String(formData.get('checked_out_at')||'')||null;
 const toIso=(value:string|null)=>value?new Date(value+':00+07:00').toISOString():null;
 const {error}=await db.rpc('admin_correct_attendance',{p_attendance_id:id,p_reason:reason,p_checked_in_at:toIso(checkedIn),p_checked_out_at:toIso(checkedOut),p_status:String(formData.get('status')||before.status)});
 if(error)throw new Error(error.message);revalidatePath('/admin/attendance');revalidatePath('/admin');
}
