import {NextResponse} from 'next/server';

export const dynamic='force-dynamic';

export async function POST(){
  return NextResponse.json({
    error:'The public intern roster is no longer available. Sign in with your registered Google account.',
  },{status:410});
}
