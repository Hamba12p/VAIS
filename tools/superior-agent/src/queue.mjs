import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { config,ensureStore,profileRoot,readJson,writeJson,sessionFile,patchState,tokenFor,lock,ignored } from './store.mjs';
import { assertNoSecrets,redactValue,repoFingerprint } from './shared.mjs';
import { captureRepository } from './facts.mjs';
import { gatewayFetch } from './transport.mjs';
export function enqueue(agent,ref,operation,payload,id=randomUUID(),localRoot=null) {
  const root=ensureStore();const clean=redactValue(payload);assertNoSecrets(clean);
  const record={version:1,id,agent,ref,operation,payload:clean,local_root:localRoot,created_at:new Date().toISOString(),attempts:0,next_attempt_at:0};
  const text=JSON.stringify(record)+'\n';if(Buffer.byteLength(text)>60000) throw new Error('Telemetry entry exceeds the size limit');
  const file=path.join(root,'spool',`${id}.jsonl`);if(!fs.existsSync(file)) fs.appendFileSync(file,text,{mode:0o600,flag:'ax'});
  return record;
}
export async function flush({maxEntries=30,budgetMs=25000,timeoutMs=8000}={}) {
  const settings=config();if(!settings||settings.paused)return {sent:0,pending:0};
  const release=lock('flush');if(!release)return {sent:0,busy:true};
  const started=Date.now();let sent=0;let attempted=0;let blocked=0;let deferred=0;
  try {
    const dir=path.join(profileRoot(),'spool');
    const files=[];
    for(const name of fs.readdirSync(dir).filter(n=>/^[a-f0-9-]{36}\.jsonl$/.test(n))) {
      const file=path.join(dir,name);
      try {const entry=readJson(file);if(!entry||entry.version!==1||!['codex','copilot'].includes(entry.agent)||!['discover','log','end_session','orphan_end'].includes(entry.operation))throw new Error('Invalid queued entry');files.push({file,entry});}
      catch {fs.renameSync(file,path.join(profileRoot(),'dead-letter',name));}
    }
    files.sort((a,b)=>Number(a.entry.operation==='orphan_end')-Number(b.entry.operation==='orphan_end')||a.entry.created_at.localeCompare(b.entry.created_at));
    for(const {file,entry} of files) {
      if(Date.now()-started>=budgetMs||attempted>=maxEntries||config()?.paused)break;
      if(entry.next_attempt_at>Date.now()){deferred++;continue;}
      const state=entry.ref?readJson(sessionFile(entry.ref)):null;
      const localRoot=entry.local_root??state?.root??entry.payload.local_cwd;
      if(localRoot&&(ignored(localRoot)||/(?:^|[\\/])\.(?:codex|copilot|superior)(?:[\\/]|$)/i.test(localRoot))){blocked++;if(entry.last_error!=='EXCLUDED_LOCAL_STATE')writeJson(file,{...entry,last_error:'EXCLUDED_LOCAL_STATE'});continue;}
      if(entry.operation==='orphan_end') {
        const capture=captureRepository(entry.payload.local_cwd);if(!capture){blocked++;writeJson(file,{...entry,last_error:'NO_REPOSITORY_CONTEXT',next_attempt_at:Date.now()+3600000});continue;}
        capture.facts.errors.push(`Unmatched ${entry.agent} session end observed at ${entry.created_at}; facts collected later.`);
        entry.operation='discover';entry.payload={repo:capture.repo,branch:capture.branch,idempotency_key:entry.id,host_session_id:entry.payload.host_session_id,facts:capture.facts,presence:true};writeJson(file,entry);
      }
      if(entry.operation!=='discover'&&!state?.remoteSessionId){blocked++;continue;}
      try {
        attempted++;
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
          const repo=entry.payload.repo;
          writeJson(path.join(profileRoot(),'cache',`discovery-${repoFingerprint(repo.root_commit_sha,repo.remote,repo.local_path_hash)}.json`),{project_id:data.project_id,repo_id:data.repo_id,context_digest:entry.payload.facts?.context?.digest??null,head:entry.payload.facts?.git?.head??null,primary_root:localRoot??null,accepted_at:new Date().toISOString(),entry_id:entry.id});
        }
        if(entry.operation==='end_session'&&entry.ref){
          if(result.data?.session_id!==state.remoteSessionId||!result.data?.handoff_id)throw new Error('Invalid handoff acknowledgement');
          if(!patchState(entry.ref,{closed:true,handoffId:result.data.handoff_id}))throw new Error('Session state is busy');
        }
        fs.unlinkSync(file);sent++;
      } catch(error) {
        const attempts=entry.attempts+1;writeJson(file,{...entry,attempts,next_attempt_at:Date.now()+Math.min(3600000,1000*2**Math.min(attempts,12)),last_error:/^HTTP_\d+$/.test(error.message)?error.message:'DELIVERY_UNAVAILABLE'});
      }
    }
    return {sent,attempted,blocked,deferred,pending:fs.readdirSync(dir).filter(n=>n.endsWith('.jsonl')).length};
  } finally {release();}
}
