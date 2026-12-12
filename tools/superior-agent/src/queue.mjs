import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { config,ensureStore,profileRoot,readJson,writeJson,sessionFile,patchState,tokenFor,lock,ignored } from './store.mjs';
import { assertNoSecrets,redactValue } from './shared.mjs';
import { captureRepository } from './facts.mjs';
import { gatewayFetch } from './transport.mjs';
export function enqueue(agent,ref,operation,payload,id=randomUUID()) {
  const root=ensureStore();const clean=redactValue(payload);assertNoSecrets(clean);
  const record={version:1,id,agent,ref,operation,payload:clean,created_at:new Date().toISOString(),attempts:0,next_attempt_at:0};
  const text=JSON.stringify(record)+'\n';if(Buffer.byteLength(text)>60000) throw new Error('Telemetry entry exceeds the size limit');
  const file=path.join(root,'spool',`${id}.jsonl`);if(!fs.existsSync(file)) fs.appendFileSync(file,text,{mode:0o600,flag:'ax'});
  return record;
}
export async function flush({maxEntries=30,budgetMs=25000,timeoutMs=8000}={}) {
  const settings=config();if(!settings||settings.paused)return {sent:0,pending:0};
  const release=lock('flush');if(!release)return {sent:0,busy:true};
  const started=Date.now();let sent=0;
  try {
    const dir=path.join(profileRoot(),'spool');
    const files=[];
    for(const name of fs.readdirSync(dir).filter(n=>/^[a-f0-9-]{36}\.jsonl$/.test(n))) {
      const file=path.join(dir,name);
      try {const entry=readJson(file);if(!entry||entry.version!==1||!['codex','copilot'].includes(entry.agent)||!['discover','log','end_session','orphan_end'].includes(entry.operation))throw new Error('Invalid queued entry');files.push({file,entry});}
      catch {fs.renameSync(file,path.join(profileRoot(),'dead-letter',name));}
    }
    files.sort((a,b)=>a.entry.created_at.localeCompare(b.entry.created_at));
    for(const {file,entry} of files.slice(0,maxEntries)) {
      if(Date.now()-started>=budgetMs)break;if(entry.next_attempt_at>Date.now())continue;
      if(entry.operation==='orphan_end') {
        const capture=captureRepository(entry.payload.local_cwd);if(!capture)continue;
        capture.facts.errors.push(`Unmatched ${entry.agent} session end observed at ${entry.created_at}; facts collected later.`);
        entry.operation='discover';entry.payload={repo:capture.repo,branch:capture.branch,idempotency_key:entry.id,host_session_id:entry.payload.host_session_id,facts:capture.facts,presence:true};writeJson(file,entry);
      }
      const state=entry.ref?readJson(sessionFile(entry.ref)):null;
      if(state?.root&&ignored(state.root))continue;
      if(entry.operation!=='discover'&&!state?.remoteSessionId)continue;
      try {
        const token=tokenFor(entry.agent);
        const {source,...payload}=entry.payload;
        const body=entry.operation==='discover'?entry.payload:{tool:entry.operation,source:source==='sentinel'?'sentinel':'hook',arguments:{...payload,session_id:state.remoteSessionId,idempotency_key:entry.id}};
        assertNoSecrets(body);
        const response=await gatewayFetch(new URL(entry.operation==='discover'?'/api/superior/discover':'/api/superior/ingest',settings.url),{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(Math.min(timeoutMs,Math.max(1000,budgetMs-(Date.now()-started))))});
        if(!response.ok) {
          if([400,409,413,415].includes(response.status)){writeJson(path.join(profileRoot(),'dead-letter',path.basename(file)),{...entry,last_error:`HTTP_${response.status}`});fs.unlinkSync(file);continue;}
          throw new Error(`HTTP_${response.status}`);
        }
        const result=await response.json();
        if(entry.operation==='discover') {
          const data=result.data;
          if(!data||!(/^[a-f0-9-]{36}$/i.test(data.project_id))||(!entry.payload.presence&&!/^[a-f0-9-]{36}$/i.test(data.session_id)))throw new Error('Invalid registration response');
          if(entry.ref&&!patchState(entry.ref,{remoteSessionId:data.session_id,projectId:data.project_id,repoId:data.repo_id,needsProfile:Boolean(data.needs_profile),brief:redactValue(result.brief??null),collisions:Array.isArray(data.collisions)?redactValue(data.collisions.slice(0,10)):[],last_sent_at:new Date().toISOString()}))throw new Error('Session state is busy');
        }
        if(entry.operation==='end_session'&&entry.ref&&!patchState(entry.ref,{closed:true}))throw new Error('Session state is busy');
        fs.unlinkSync(file);sent++;
      } catch(error) {
        const attempts=entry.attempts+1;writeJson(file,{...entry,attempts,next_attempt_at:Date.now()+Math.min(3600000,1000*2**Math.min(attempts,12)),last_error:/^HTTP_\d+$/.test(error.message)?error.message:'DELIVERY_UNAVAILABLE'});
      }
    }
    return {sent,pending:fs.readdirSync(dir).filter(n=>n.endsWith('.jsonl')).length};
  } finally {release();}
}
