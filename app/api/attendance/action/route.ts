import {NextResponse} from 'next/server';

export const dynamic='force-dynamic';

export async function POST(){
  return NextResponse.json({
    error:'Anonymous attendance recording has been disabled. Sign in with your registered Google account.',
  },{status:410});
}
