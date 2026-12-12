'use client';
import { useActionState,useState } from 'react';
import { shareReport } from '@/app/(superior)/superior/comms/actions';
import { buttonClass,fieldClass } from './ui';
export function ShareControl({id}:{id:string}) {
  const [state,action,pending]=useActionState(shareReport,{});
  return <form action={action} className="space-y-3"><input type="hidden" name="id" value={id}/><label className="block">Link lifetime in days<input name="days" type="number" required min="1" max="30" defaultValue="7" className={fieldClass}/></label><button disabled={pending} className={buttonClass}>Create expiring snapshot link</button>{state.error&&<p role="alert">{state.error}</p>}{state.url&&<p className="break-all" role="status">Copy this link now: <a href={state.url} className="underline">{typeof location==='undefined'?state.url:location.origin+state.url}</a></p>}</form>;
}
export function DocumentControls({body,subject='',email,phone}:{body:string;subject?:string;email?:string|null;phone?:string|null}) {
  const [copied,setCopied]=useState('');const digits=phone?.replace(/\D/g,'');
  const mailto=`mailto:${email?encodeURIComponent(email):''}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  return <div className="no-print flex flex-wrap items-center gap-4"><button type="button" className={buttonClass} onClick={async()=>{try{await navigator.clipboard.writeText(body);setCopied('Copied.');}catch{setCopied('Copy unavailable. Select the document text to copy it.');}}}>Copy text</button><button type="button" className="min-h-11 underline" onClick={()=>window.print()}>Print or save PDF</button>{email&&<a className="underline" href={mailto}>Open email draft</a>}{digits&&/^[0-9]{7,15}$/.test(digits)&&<a className="underline" href={`https://wa.me/${digits}?text=${encodeURIComponent(body)}`} target="_blank" rel="noopener noreferrer">Open WhatsApp draft</a>}<span role="status" className="text-sm">{copied}</span></div>;
}
export function AiDraft({projectId,kind,onDraft}:{projectId:string;kind:string;onDraft:(text:string)=>void}) {
  const [busy,setBusy]=useState(false);const [message,setMessage]=useState('');
  return <div className="space-y-2"><button type="button" disabled={busy} className={buttonClass} onClick={async()=>{setBusy(true);setMessage('');try{const response=await fetch('/api/superior/draft',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({project_id:projectId,kind})});const result=await response.json();if(!response.ok)throw new Error(result.error??'Drafting unavailable.');onDraft(result.body);setMessage('AI draft loaded. Review all claims and save it.');}catch(error){setMessage(error instanceof Error?error.message:'Drafting unavailable.');}finally{setBusy(false);}}}>{busy?'Drafting…':'Draft with AI'}</button><p role="status" className="text-sm">{message}</p></div>;
}
