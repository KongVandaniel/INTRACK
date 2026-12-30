import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export async function requireAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/admin/login');
  const { data: admin } = await supabase.from('admins')
    .select('id,email,display_name,role').eq('auth_user_id', user.id).eq('active', true).maybeSingle();
  if (!admin) redirect('/login?error=not-authorized');
  return { user, admin };
}

export async function requireIntern() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const { data: intern } = await supabase.from('interns')
    .select('id,full_name,email,intern_code,active')
    .eq('auth_user_id', user.id).eq('active', true).maybeSingle();
  if (!intern) redirect('/login?error=not-authorized');
  return { user, intern };
}
