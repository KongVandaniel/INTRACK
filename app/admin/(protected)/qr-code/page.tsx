import {QRPrint} from '@/components/qr-print';

export default function QRCodePage(){
  const url=`${process.env.NEXT_PUBLIC_APP_URL||'http://localhost:3000'}/login`;
  return (
    <>
      <h1 className="page-title">INTRACK access QR code</h1>
      <p className="subtle" style={{marginTop:7,marginBottom:22}}>Display this QR code at the workplace. Interns scan it, sign in with their registered Google account, and open their personal attendance dashboard.</p>
      <QRPrint url={url}/>
    </>
  );
}
