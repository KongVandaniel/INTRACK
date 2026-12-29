'use client';

import {useState} from 'react';
import {Check,Copy,ExternalLink} from 'lucide-react';

export function AdminInvitationCopy({email}:{email:string}) {
  const [copied,setCopied]=useState(false);
  const inviteUrl=typeof window==='undefined'?'':`${window.location.origin}/admin/accept-invite?email=${encodeURIComponent(email)}`;

  async function copy(){
    try{
      const url=`${window.location.origin}/admin/accept-invite?email=${encodeURIComponent(email)}`;
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(()=>setCopied(false),2200);
    }catch{
      setCopied(false);
    }
  }

  return (
    <div style={{display:'flex',alignItems:'center',gap:6,flexWrap:'wrap'}}>
      <button type="button" className="btn btn-secondary" onClick={copy} style={{padding:'6px 9px',fontSize:11}}>
        {copied?<Check size={13}/>:<Copy size={13}/>} {copied?'Copied':'Copy sign-in link'}
      </button>
      <a href={inviteUrl||undefined} className="subtle" target="_blank" rel="noreferrer" style={{fontSize:11,display:'inline-flex',gap:4,alignItems:'center'}}>
        Preview <ExternalLink size={11}/>
      </a>
    </div>
  );
}
