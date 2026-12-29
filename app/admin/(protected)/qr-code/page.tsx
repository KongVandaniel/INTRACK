import {QRPrint} from '@/components/qr-print';
export default function QRCodePage(){
 const url=`${process.env.NEXT_PUBLIC_APP_URL||'http://localhost:3000'}/login`;
 return <><h1 className="page-title">INTRACK access QR code</h1><p className="subtle" style={{marginTop:7,marginBottom:22}}>Display this QR code at the workplace. Interns sign in with their registered Microsoft 365 account before seeing their attendance actions.</p><QRPrint url={url}/></>;
}
