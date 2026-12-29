import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function GET(request:NextRequest) {
  const {origin}=new URL(request.url);
  const code=request.nextUrl.searchParams.get('code');
  if(!code) return NextResponse.redirect(new URL('/login?error=oauth',origin));
  const supabase=await createClient();
  const {error:exchangeError}=await supabase.auth.exchangeCodeForSession(code);
  if(exchangeError) return NextResponse.redirect(new URL('/login?error=oauth',origin));
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) return NextResponse.redirect(new URL('/login?error=oauth',origin));
  const {data:admin}=await supabase.from('admins').select('id').eq('auth_user_id',user.id).eq('active',true).maybeSingle();
  if(admin) return NextResponse.redirect(new URL('/admin',origin));
  const {data:internId,error:linkError}=await supabase.rpc('link_intern_identity');
  if(!linkError&&internId) return NextResponse.redirect(new URL('/intern',origin));
  await supabase.auth.signOut();
  return NextResponse.redirect(new URL('/login?error=not-authorized',origin));
}
