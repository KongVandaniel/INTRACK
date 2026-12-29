'use server';
import {revalidatePath} from 'next/cache';
import {redirect} from 'next/navigation';
import {requireAdmin} from '@/lib/auth';
import {createClient} from '@/lib/supabase/server';

export async function reviewLeaveRequest(formData:FormData) {
  await requireAdmin();
  const requestId=String(formData.get('request_id')||'');
  const approve=String(formData.get('decision')||'')==='approve';
  const note=String(formData.get('decision_note')||'').trim();
  if(!requestId) redirect('/admin/leave?error=invalid-request');
  const supabase=await createClient();
  const {error}=await supabase.rpc('review_leave_request',{p_request_id:requestId,p_approve:approve,p_decision_note:note||null});
  if(error) redirect('/admin/leave?error=review-failed');
  revalidatePath('/admin/leave'); revalidatePath('/intern/requests'); revalidatePath('/admin');
  redirect('/admin/leave?success=reviewed');
}
