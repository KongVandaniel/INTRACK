import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export async function requireAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/admin/login');

  const { data: admin } = await supabase
    .from('admins')
    .select('id,email,display_name,role')
    .eq('auth_user_id', user.id)
    .eq('active', true)
    .maybeSingle();

  if (!admin) redirect('/attendance?error=not-authorized');
  return { user, admin };
}
