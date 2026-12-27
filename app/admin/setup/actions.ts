'use server';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

function setupError(code: string): never {
  redirect(`/admin/setup?error=${encodeURIComponent(code)}`);
}

export async function beginAdminSetup(formData: FormData) {
  const email = String(formData.get('email') || '').trim().toLowerCase();
  const password = String(formData.get('password') || '');
  const expectedEmail = process.env.INTRACK_ADMIN_EMAIL?.trim().toLowerCase();
  const setupToken = process.env.INTRACK_SETUP_TOKEN;
  if (!expectedEmail || !setupToken) setupError('not-configured');
  if (email !== expectedEmail) setupError('wrong-email');
  if (password.length < 12) setupError('weak-password');

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/admin/setup` },
  });
  if (error) setupError(error.message.toLowerCase().includes('already registered') ? 'already-registered' : 'signup-failed');

  if (data.session) {
    const { error: claimError } = await supabase.rpc('claim_first_admin', { p_token: setupToken });
    if (claimError) setupError('claim-failed');
    redirect('/admin');
  }
  redirect('/admin/setup?check-email=1');
}

export async function completeAdminSetup() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/admin/login');
  const expectedEmail = process.env.INTRACK_ADMIN_EMAIL?.trim().toLowerCase();
  const setupToken = process.env.INTRACK_SETUP_TOKEN;
  if (!expectedEmail || user.email?.toLowerCase() !== expectedEmail || !setupToken) setupError('wrong-account');
  const { error } = await supabase.rpc('claim_first_admin', { p_token: setupToken });
  if (error) setupError('claim-failed');
  redirect('/admin');
}
