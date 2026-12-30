import {headers} from 'next/headers';
import {QRPrint} from '@/components/qr-print';

export const dynamic='force-dynamic';

export default async function QRCodePage(){
  const requestHeaders=await headers();
  const forwardedHost=requestHeaders.get('x-forwarded-host')?.split(',')[0]?.trim();
  const requestHost=forwardedHost||requestHeaders.get('host');
  const forwardedProtocol=requestHeaders.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const protocol=forwardedProtocol==='http'||forwardedProtocol==='https'
    ?forwardedProtocol
    :(requestHost?.startsWith('localhost')?'http':'https');
  const deploymentHost=process.env.VERCEL_URL;
  const origin=requestHost
    ?`${protocol}://${requestHost}`
    :process.env.NEXT_PUBLIC_APP_URL||(
      deploymentHost?`https://${deploymentHost}`:'http://localhost:3000'
    );
  const url=`${origin.replace(/\/+$/,'')}/login`;

  return (
    <div className="configuration-page configuration-page--qr">
      <header className="configuration-heading">
        <h1 className="page-title">INTRACK access QR code</h1>
        <p className="subtle">Display this QR code at the workplace. Interns scan it, sign in with their registered Google account, and open their personal attendance dashboard.</p>
      </header>
      <QRPrint url={url}/>
    </div>
  );
}
