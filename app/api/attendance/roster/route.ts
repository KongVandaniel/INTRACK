import { NextRequest, NextResponse } from 'next/server';
import { publicClient } from '@/lib/supabase/public';
export const dynamic = 'force-dynamic';
export async function POST(request: NextRequest) {
  try {
    const origin = request.headers.get('origin');
    if (origin && origin !== request.nextUrl.origin) return NextResponse.json({ error: 'Cross-site requests are not allowed.' }, { status: 403 });
    if (!request.headers.get('content-type')?.includes('application/json')) return NextResponse.json({ error: 'Invalid request format.' }, { status: 415 });
    const body = await request.json();
    const { sessionId, latitude, longitude, accuracy } = body;
    if (!sessionId || !Number.isFinite(latitude) || !Number.isFinite(longitude) || !Number.isFinite(accuracy)) return NextResponse.json({ error: 'A valid location and session are required.' }, { status: 400 });
    const { data, error } = await publicClient().rpc('get_attendance_roster', { p_session_id: sessionId, p_latitude: latitude, p_longitude: longitude, p_accuracy: accuracy });
    if (error) return NextResponse.json({ error: error.message }, { status: 403 });
    return NextResponse.json({ interns: data || [] });
  } catch {
    return NextResponse.json({ error: 'Unable to verify location or load the intern list.' }, { status: 500 });
  }
}
