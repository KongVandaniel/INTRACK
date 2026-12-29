import {NextRequest,NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';

function safeTransferDestination(value:string|null,origin:string,role:string) {
  if(!value||role!=='owner')return null;
  try{
    const parsed=new URL(value,origin);
    if(parsed.origin!==origin||parsed.pathname!=='/admin/administrators/confirm-transfer')return null;
    const target=parsed.searchParams.get('target_admin_id');
    const email=parsed.searchParams.get('confirm_email');
    if(!target||!email||email.length>320)return null;
    return parsed.pathname+parsed.search;
  }catch{return null;}
}

export async function GET(request:NextRequest) {
  const origin=new URL(request.url).origin;
  const tokenHash=request.nextUrl.searchParams.get('token_hash');
  const tokenType=request.nextUrl.searchParams.get('type');
  // Email invite/recovery links are handled by the explicit confirmation screen.
  // Do not consume a one-time token on this server route because email scanners
  // may prefetch links before the invited person opens them.
  if(tokenHash&&(tokenType==='invite'||tokenType==='recovery')){
    const params=new URLSearchParams({token_hash:tokenHash,type:tokenType});
    const next=request.nextUrl.searchParams.get('next');
    if(next==='/admin/accept-invite')params.set('next',next);
    return NextResponse.redirect(new URL('/admin/setup?'+params.toString(),origin));
  }

  const code=request.nextUrl.searchParams.get('code');
  if(!code)return NextResponse.redirect(new URL('/login?error=oauth',origin));
  const supabase=await createClient();
  const {error:exchangeError}=await supabase.auth.exchangeCodeForSession(code);
  if(exchangeError)return NextResponse.redirect(new URL('/login?error=oauth',origin));
  const {data:{user}}=await supabase.auth.getUser();
  if(!user)return NextResponse.redirect(new URL('/login?error=oauth',origin));

  const {data:admin}=await supabase.from('admins').select('id,role').eq('auth_user_id',user.id).eq('active',true).maybeSingle();
  if(admin){
    const next=safeTransferDestination(request.nextUrl.searchParams.get('next'),origin,admin.role);
    if(next)return NextResponse.redirect(new URL(next,origin));
    return NextResponse.redirect(new URL('/admin',origin));
  }

  const {data:invitation,error:invitationError}=await supabase.rpc('get_my_admin_invitation');
  if(!invitationError&&invitation?.email){
    return NextResponse.redirect(new URL('/admin/accept-invite?email='+encodeURIComponent(invitation.email),origin));
  }

  const {data:internId,error:linkError}=await supabase.rpc('link_intern_identity');
  if(!linkError&&internId)return NextResponse.redirect(new URL('/intern',origin));

  await supabase.auth.signOut();
  return NextResponse.redirect(new URL('/login?error=not-authorized',origin));
}
