import { NextResponse } from 'next/server';
import { publicClient } from '@/lib/supabase/public';
export const dynamic = 'force-dynamic';
export async function GET() {
  try {
    const { data, error } = await publicClient().rpc('get_attendance_bootstrap');
    if (error) return NextResponse.json({ error: 'Attendance service is not configured yet.' }, { status: 503 });
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: 'Attendance service is not configured yet.' }, { status: 503 });
  }
}
