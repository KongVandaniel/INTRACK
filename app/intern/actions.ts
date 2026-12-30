'use server';
import {revalidatePath} from 'next/cache';
import {redirect} from 'next/navigation';
import {requireIntern} from '@/lib/auth';
import {createClient} from '@/lib/supabase/server';

export async function submitLeaveRequest(formData:FormData) {
  await requireIntern();
  const supabase=await createClient();
  const {error}=await supabase.rpc('create_my_leave_request',{
    p_start_date:String(formData.get('start_date')||''),
    p_end_date:String(formData.get('end_date')||''),
    p_reason:String(formData.get('reason')||'').trim(),
    p_session_ids:formData.getAll('session_ids').map(String).filter(Boolean),
  });
  if(error) redirect('/intern/requests?error=request-failed');
  revalidatePath('/intern/requests');
  redirect('/intern/requests?success=submitted');
}
export async function cancelLeaveRequest(formData:FormData) {
  await requireIntern();
  const supabase=await createClient();
  const {error}=await supabase.rpc('cancel_my_leave_request',{p_request_id:String(formData.get('request_id')||'')});
  if(error) redirect('/intern/requests?error=cancel-failed');
  revalidatePath('/intern/requests');
  redirect('/intern/requests?success=cancelled');
}
