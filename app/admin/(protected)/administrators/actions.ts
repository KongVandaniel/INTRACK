'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

function ownerOnly(role: string) {
  if (role !== 'owner') redirect('/admin');
}

export async function inviteAdmin(formData: FormData) {
  const { admin } = await requireAdmin();
  ownerOnly(admin.role);

  const email = String(formData.get('email') || '').trim().toLowerCase();
  if (!email || email.length > 320 || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) {
    redirect('/admin/administrators?error=invalid-email');
  }

  const supabase = await createClient();
  const { error } = await supabase.functions.invoke('invite-admin', {
    body: { email },
  });

  if (error) {
    redirect('/admin/administrators?error=invite-failed');
  }

  revalidatePath('/admin/administrators');
  redirect('/admin/administrators?success=invited');
}

export async function revokeAdminInvitation(formData: FormData) {
  const { admin } = await requireAdmin();
  ownerOnly(admin.role);

  const invitationId = String(formData.get('invitation_id') || '');
  const supabase = await createClient();
  const { error } = await supabase.rpc('owner_revoke_admin_invitation', {
    p_invitation_id: invitationId,
  });

  if (error) redirect('/admin/administrators?error=invite-revoke-failed');
  revalidatePath('/admin/administrators');
  redirect('/admin/administrators?success=invite-revoked');
}

export async function setAdminActive(formData: FormData) {
  const { admin } = await requireAdmin();
  ownerOnly(admin.role);

  const adminId = String(formData.get('admin_id') || '');
  const currentActiveValue = String(formData.get('active') || '');
  if (!adminId || !['true', 'false'].includes(currentActiveValue)) {
    redirect('/admin/administrators?error=admin-update-failed');
  }

  // The form posts the current status. The RPC expects the target status.
  // Invert it so Deactivate sends false and Reactivate sends true.
  const targetActive = currentActiveValue !== 'true';

  const supabase = await createClient();
  const { error } = await supabase.rpc('owner_set_admin_active', {
    p_admin_id: adminId,
    p_active: targetActive,
  });

  if (error) redirect('/admin/administrators?error=admin-update-failed');
  revalidatePath('/admin/administrators');
  redirect('/admin/administrators?success=admin-updated');
}
