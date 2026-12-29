'use client';
import {QRCodeSVG} from 'qrcode.react';
import {Printer,ExternalLink,ShieldCheck} from 'lucide-react';

export function QRPrint({url}:{url:string}) {
  return (
    <div className="card" style={{maxWidth:540,textAlign:'center',padding:32}}>
      <div className="brand-mark" style={{margin:'0 auto 15px'}}>I</div>
      <div style={{fontSize:24,fontWeight:850,letterSpacing:'-.05em'}}>INTRACK</div>
      <p className="subtle" style={{marginTop:6}}>Intern attendance portal</p>
      <div style={{display:'flex',justifyContent:'center',padding:20}}>
        <QRCodeSVG value={url} size={240} level="H" includeMargin/>
      </div>
      <div style={{fontWeight:800,fontSize:18,letterSpacing:'-.02em'}}>SCAN TO OPEN ATTENDANCE</div>
      <p className="subtle" style={{fontSize:12,maxWidth:360,margin:'8px auto 0'}}>
        Scan at the workplace, sign in with your registered Google account, and verify your location before checking in or out.
      </p>
      <div className="notice notice-info" style={{maxWidth:350,margin:'16px auto',fontSize:11,textAlign:'left'}}>
        <ShieldCheck size={14} style={{display:'inline',verticalAlign:'-3px',marginRight:5}}/>Attendance is accepted only within the configured 1 km office area.
      </div>
      <p style={{fontSize:11,color:'#64748b',wordBreak:'break-all'}}>{url}</p>
      <div style={{display:'flex',gap:9,justifyContent:'center',marginTop:15,flexWrap:'wrap'}}>
        <button className="btn btn-primary" onClick={()=>window.print()}><Printer size={16}/> Print QR code</button>
        <a className="btn btn-secondary" href={url} target="_blank" rel="noreferrer"><ExternalLink size={15}/> Open portal</a>
      </div>
      <style jsx global>{`@media print{body{background:#fff!important}.sidebar,.topbar,.mobile-nav,.content>h1,.content>p,.no-print{display:none!important}.main{margin:0!important}.content{padding:0!important}.card{box-shadow:none!important;border:0!important;margin:0 auto!important}.btn{display:none!important}}`}</style>
    </div>
  );
}
