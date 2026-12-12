'use client';
import { useEffect,useState } from 'react';
import { buttonClass } from './ui';
type InstallEvent=Event & {prompt:()=>Promise<void>;userChoice:Promise<{outcome:string}>};
export function PwaInstall() {
  const [prompt,setPrompt]=useState<InstallEvent|null>(null);const [status,setStatus]=useState('Use your browser’s Install or Add to Home Screen option.');
  useEffect(()=>{const handler=(event:Event)=>{event.preventDefault();setPrompt(event as InstallEvent);};window.addEventListener('beforeinstallprompt',handler);if('serviceWorker' in navigator)navigator.serviceWorker.register('/superior-sw.js',{scope:'/superior',updateViaCache:'none'}).catch(()=>setStatus('Installation service unavailable. The web workspace remains available.'));return()=>window.removeEventListener('beforeinstallprompt',handler);},[]);
  return <div className="space-y-3">{prompt&&<button className={buttonClass} onClick={async()=>{await prompt.prompt();const choice=await prompt.userChoice;setStatus(choice.outcome==='accepted'?'Installation requested.':'Installation dismissed.');setPrompt(null);}}>Install Superior</button>}<p className="text-sm" role="status">{status} Private workspace data is not cached for offline access.</p></div>;
}
