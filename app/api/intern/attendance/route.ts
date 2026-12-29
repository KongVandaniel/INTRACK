import {NextRequest,NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
export const dynamic='force-dynamic';
export async function POST(request:NextRequest) {
 try {
  const origin=request.headers.get('origin');
  if(origin&&origin!==request.nextUrl.origin)return NextResponse.json({error:'Cross-site attendance requests are not allowed.'},{status:403});
  if(!request.headers.get('content-type')?.includes('application/json'))return NextResponse.json({error:'Invalid request format.'},{status:415});
  const body=await request.json();
  const {sessionId,action,latitude,longitude,accuracy}=body;
  if(typeof sessionId!=='string'||!sessionId||!['check_in','check_out'].includes(action)||![latitude,longitude,accuracy].every(Number.isFinite))return NextResponse.json({error:'Provide a valid session, action and GPS reading.'},{status:400});
  if(Math.abs(latitude)>90||Math.abs(longitude)>180||accuracy<0||accuracy>100)return NextResponse.json({error:'Your GPS reading is invalid or not accurate enough. Retry with a clearer signal.'},{status:422});
  const supabase=await createClient();
  const {data:{user},error:userError}=await supabase.auth.getUser();
  if(userError||!user)return NextResponse.json({error:'Sign in with your registered Microsoft 365 account first.'},{status:401});
  const {data:intern,error:internError}=await supabase.from('interns').select('id').eq('auth_user_id',user.id).eq('active',true).maybeSingle();
  if(internError||!intern)return NextResponse.json({error:'Your INTRACK intern account is inactive or not registered.'},{status:403});
  const {data,error}=await supabase.rpc('record_my_attendance_action',{p_session_id:sessionId,p_action:action,p_latitude:latitude,p_longitude:longitude,p_accuracy:accuracy});
  if(error)return NextResponse.json({error:error.message||'Attendance could not be recorded.'},{status:400});
  return NextResponse.json({success:true,...data});
 }catch{return NextResponse.json({error:'Unable to process attendance right now. Please try again.'},{status:500});}
}
