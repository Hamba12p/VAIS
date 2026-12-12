'use client';
import { useEffect,useState } from 'react';
type Agent={id:string;project_id:string;actor:string;branch:string|null;last_seen_at:string};
export function AgentsNow({initial}:{initial:Agent[]}) {
  const [agents,setAgents]=useState(initial);const [stale,setStale]=useState(false);
  useEffect(()=>{let active=true;const controller=new AbortController();const refresh=async()=>{if(document.hidden)return;try{const response=await fetch('/api/superior/agents',{signal:controller.signal,cache:'no-store'});if(!response.ok)throw new Error();const result=await response.json();if(active){setAgents(result.agents);setStale(false);}}catch{if(active)setStale(true);}};const timer=setInterval(refresh,30000);return()=>{active=false;controller.abort();clearInterval(timer);};},[]);
  const counts=new Map<string,number>();for(const a of agents)counts.set(a.project_id,(counts.get(a.project_id)??0)+1);
  return <aside aria-label="Active agents" className="rounded-xl border border-[var(--s-border)] p-4"><h2 className="text-sm font-semibold">Agents now {stale&&'(refresh unavailable)'}</h2>{!agents.length?<p className="mt-2 text-sm text-[var(--s-muted)]">No recent active sessions.</p>:<ul className="mt-2 flex flex-wrap gap-5">{agents.map(a=><li key={a.id} className="text-sm"><a className="underline" href={`/superior/projects/${a.project_id}/sessions`}>{a.actor} · {a.branch??'unknown branch'}</a>{(counts.get(a.project_id)??0)>1&&<strong className="ml-2">Concurrent work</strong>}</li>)}</ul>}</aside>;
}
