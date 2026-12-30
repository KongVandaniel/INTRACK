'use client';

import {useState} from 'react';
import {Check,Copy} from 'lucide-react';

export function AdminInvitationCopy({email}:{email:string}) {
  const [copied,setCopied]=useState(false);

  async function copy(){
    try{
      const url=new URL('/admin/accept-invite',window.location.origin);
      url.searchParams.set('email',email);
      await navigator.clipboard.writeText(url.toString());
      setCopied(true);
      window.setTimeout(()=>setCopied(false),2200);
    }catch{
      setCopied(false);
    }
  }

  return (
    <button type="button" className="btn btn-secondary" onClick={copy} style={{padding:'6px 9px',fontSize:11}}>
      {copied?<Check size={13}/>:<Copy size={13}/>} {copied?'Copied':'Copy sign-in link'}
    </button>
  );
}
