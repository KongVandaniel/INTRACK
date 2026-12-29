'use server';
import {redirect} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';
export async function login(formData:FormData){
 const email=String(formData.get('email')||'').trim().toLowerCase();
 const password=String(formData.get('password')||'');
 const supabase=await createClient();
 const {data,error}=await supabase.auth.signInWithPassword({email,password});
 if(error||!data.user)redirect('/admin/login?error=invalid');
 const {data:admin}=await supabase.from('admins').select('id').eq('auth_user_id',data.user.id).eq('active',true).maybeSingle();
 if(!admin){await supabase.auth.signOut();redirect('/admin/login?error=invalid');}
 redirect('/admin');
}
export async function logout(){const supabase=await createClient();await supabase.auth.signOut();redirect('/login');}
