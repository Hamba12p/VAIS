"use client";
import { useActionState,useState } from 'react';
import { createAgentToken,type TokenState } from '@/app/(superior)/superior/tokens/actions';
import { scopes } from '@/lib/superior/agent-permissions';
import { fieldClass,buttonClass } from './ui';
export function TokenForm({projects}:{projects:{id:string;name:string}[]}) {
  const [state,action,pending]=useActionState<TokenState,FormData>(createAgentToken,{});
  const [scope,setScope]=useState('selected');
  return <div className="space-y-5"><form action={action} className="grid gap-4 sm:grid-cols-2">
    <label>Name<input name="name" className={fieldClass} required maxLength={100} /></label>
    <label>Agent<select name="actor" className={fieldClass}><option value="codex">Codex</option><option value="copilot">Copilot</option></select></label>
    <label>Expires in days<input name="days" type="number" className={fieldClass} min="1" max="365" defaultValue={90} required /></label>
    <label>Project scope<select name="scope" className={fieldClass} value={scope} onChange={e=>setScope(e.target.value)}><option value="selected">Selected projects</option><option value="all">All projects, including discovery</option></select></label>
    {scope==='selected' && <label className="sm:col-span-2">Projects<select name="projects" multiple size={Math.min(6,Math.max(2,projects.length))} className={fieldClass}>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select><span className="text-xs text-[var(--s-muted)]">Select one or more projects. All-project scope is required to discover new repositories.</span></label>}
    <fieldset className="space-y-2 sm:col-span-2"><legend className="mb-3">Permissions</legend>{scopes.map(permission=><label key={permission} className="flex items-center gap-3 text-sm"><input type="checkbox" name="scopes" value={permission} defaultChecked />{permission}</label>)}</fieldset>
    <div><button disabled={pending} className={buttonClass}>{pending?'Creating…':'Create token'}</button></div>
  </form>{state.error && <p role="alert">{state.error}</p>}{state.token && <section className="space-y-3 rounded-lg border border-[var(--s-accent)] p-4" aria-label="New agent token"><p>Copy this token now. It will not be shown again after leaving this page.</p><code className="block break-all text-sm">{state.token}</code></section>}</div>;
}
