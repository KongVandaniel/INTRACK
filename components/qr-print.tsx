'use client';
import {QRCodeSVG} from 'qrcode.react';
import {Printer,ExternalLink,ShieldCheck} from 'lucide-react';
import {IntrackLogo} from '@/components/intrack-logo';

export function QRPrint({url}:{url:string}) {
  return (
    <section className="card qr-print-card" aria-label="Printable INTRACK attendance QR code">
      <div className="qr-print-brand"><IntrackLogo/></div>
      <p className="subtle" style={{margin:'7px 0 22px'}}>Intern attendance portal</p>
      <div className="qr-code-frame">
        <QRCodeSVG value={url} size={280} level="H" includeMargin bgColor="#ffffff" fgColor="#11110f"/>
      </div>
      <h2 className="qr-print-instruction" style={{marginTop:22}}>SCAN TO OPEN ATTENDANCE</h2>
      <p className="qr-print-description">
        Scan at the workplace, sign in with your registered Google account, and verify your location before checking in or out.
      </p>
      <div className="notice notice-info" style={{maxWidth:410,margin:'18px auto',fontSize:11,textAlign:'left'}}>
        <ShieldCheck size={14} style={{display:'inline',verticalAlign:'-3px',marginRight:5}}/>Attendance is accepted only within the configured 1 km office area.
      </div>
      <p className="subtle" style={{fontSize:11,wordBreak:'break-all',margin:'0 auto',maxWidth:520}}>{url}</p>
      <div style={{display:'flex',gap:9,justifyContent:'center',marginTop:18,flexWrap:'wrap'}}>
        <button className="btn btn-primary" onClick={()=>window.print()}><Printer size={16}/> Print QR code</button>
        <a className="btn btn-secondary" href={url} target="_blank" rel="noreferrer"><ExternalLink size={15}/> Open portal</a>
      </div>
      <style jsx global>{`@media print{body{background:#fff!important}.workspace-header,.sidebar,.topbar,.mobile-nav,.configuration-heading,.no-print{display:none!important}.main{margin:0!important}.content{max-width:none!important;padding:0!important}.qr-print-card{box-shadow:none!important;border:0!important;margin:0 auto!important}.btn{display:none!important}}`}</style>
    </section>
  );
}
