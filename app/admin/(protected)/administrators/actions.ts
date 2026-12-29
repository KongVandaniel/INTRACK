'use server';

import {revalidatePath} from 'next/cache';
import {redirect} from 'next/navigation';
import {requireAdmin} from '@/lib/auth';
import {createClient} from '@/lib/supabase/server';
import {headers} from 'next/headers';

function ownerOnly(role:string){
  if(role!=='owner')redirect('/admin');
}

export async function inviteAdmin(formData:FormData){
  const {admin}=await requireAdmin();
  ownerOnly(admin.role);
  const email=String(formData.get('email')||'').trim().toLowerCase();
  if(!email||email.length>320||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){
    redirect('/admin/administrators?error=invalid-email');
  }

  const supabase=await createClient();
  const {data,error}=await supabase.functions.invoke('invite-admin',{body:{email}});
  if(error||!data?.ok){
    redirect('/admin/administrators?error=invite-failed');
  }
  revalidatePath('/admin/administrators');
  const delivery=data.delivery==='share-link'?'share-link':'email';
  redirect('/admin/administrators?success=invited&delivery='+delivery+'&email='+encodeURIComponent(email));
}

export async function revokeAdminInvitation(formData:FormData){
  const {admin}=await requireAdmin();
  ownerOnly(admin.role);
  const invitationId=String(formData.get('invitation_id')||'');
  if(!invitationId)redirect('/admin/administrators?error=invite-revoke-failed');
  const supabase=await createClient();
  const {error}=await supabase.rpc('owner_revoke_admin_invitation',{p_invitation_id:invitationId});
  if(error)redirect('/admin/administrators?error=invite-revoke-failed');
  revalidatePath('/admin/administrators');
  redirect('/admin/administrators?success=invite-revoked');
}

export async function setAdminActive(formData:FormData){
  const {admin}=await requireAdmin();
  ownerOnly(admin.role);
  const adminId=String(formData.get('admin_id')||'');
  const currentActiveValue=String(formData.get('active')||'');
  if(!adminId||!['true','false'].includes(currentActiveValue)){
    redirect('/admin/administrators?error=admin-update-failed');
  }
  const targetActive=currentActiveValue!=='true';
  const supabase=await createClient();
  const {error}=await supabase.rpc('owner_set_admin_active',{p_admin_id:adminId,p_active:targetActive});
  if(error){
    if(error.code==='P0001'&&/active intern account/i.test(error.message)){
      redirect('/admin/administrators?error=admin-role-conflict');
    }
    redirect('/admin/administrators?error=admin-update-failed');
  }
  revalidatePath('/admin/administrators');
  redirect('/admin/administrators?success=admin-updated');
}

export async function transferOwnership(formData:FormData){
  const {admin}=await requireAdmin();
  ownerOnly(admin.role);
  const targetAdminId=String(formData.get('target_admin_id')||'').trim();
  const confirmEmail=String(formData.get('confirm_email')||'').trim().toLowerCase();
  const confirmation=String(formData.get('confirmation')||'').trim().toUpperCase();
  if(!targetAdminId||!confirmEmail||confirmEmail.length>320||confirmation!=='TRANSFER OWNERSHIP'){
    redirect('/admin/administrators?error=transfer-invalid');
  }

  const supabase=await createClient();
  const {error}=await supabase.rpc('owner_transfer_ownership',{
    p_target_admin_id:targetAdminId,
    p_confirm_email:confirmEmail,
  });
  if(error)redirect('/admin/administrators?error=transfer-failed');
  revalidatePath('/admin');
  revalidatePath('/admin/administrators');
  redirect('/admin?success=ownership-transferred');
}
