import { NextRequest, NextResponse } from 'next/server';
import { publicClient } from '@/lib/supabase/public';
export const dynamic = 'force-dynamic';
export async function POST(request:NextRequest) {
 try {
  const origin=request.headers.get('origin');
  if(origin && origin !== request.nextUrl.origin) return NextResponse.json({error:'Cross-site attendance requests are not allowed.'},{status:403});
  if(!request.headers.get('content-type')?.includes('application/json')) return NextResponse.json({error:'Invalid request format.'},{status:415});
  const body = await request.json();
  const { internId, sessionId, action, latitude, longitude, accuracy } = body;
  if (!internId || !sessionId || !['check_in','check_out'].includes(action) || !Number.isFinite(latitude) || !Number.isFinite(longitude) || !Number.isFinite(accuracy)) return NextResponse.json({error:'Please provide a valid attendance request and location.'},{status:400});
  if (accuracy > 100) return NextResponse.json({error:'Your location is not accurate enough. Move somewhere with a clearer GPS signal and try again.'},{status:422});
  const db = publicClient();
  const { data, error } = await db.rpc('record_attendance_action', { p_intern_id:internId, p_session_id:sessionId, p_action:action, p_latitude:latitude, p_longitude:longitude, p_accuracy:accuracy });
  if (error) return NextResponse.json({error:error.message || 'Attendance could not be recorded.'},{status:400});
  return NextResponse.json({success:true, ...data});
 } catch { return NextResponse.json({error:'Unable to process attendance right now. Please try again.'},{status:500}); }
}
