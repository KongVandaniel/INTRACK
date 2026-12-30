import {NextResponse} from 'next/server';

export const dynamic='force-dynamic';

export async function GET(){
  return NextResponse.json({
    error:'The public attendance flow has been retired. Sign in with your registered Google account to use the intern dashboard.',
  },{status:410});
}
