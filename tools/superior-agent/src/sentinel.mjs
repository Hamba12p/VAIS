import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { config,ensureStore,profileRoot,readJson,writeJson,digest,eventId,ignored,lock,patchState } from './store.mjs';
import { captureRepository,snapshot } from './facts.mjs';
import { enqueue,flush } from './queue.mjs';

export function heartbeat(cwd=process.cwd()) {
  const settings=config();if(!settings||settings.paused||ignored(cwd))return;
  const root=ensureStore();const dir=path.join(root,'heartbeats');fs.mkdirSync(dir,{recursive:true});
  writeJson(path.join(dir,`${digest(path.resolve(cwd))}.json`),{cwd:path.resolve(cwd),observed_at:new Date().toISOString()});
}
export function findRepositories(roots,{maxDirectories=2000,maxDepth=4}={}) {
  const found=[];let visited=0;
  const excluded=new Set(['node_modules','.git','.next','dist','build','.venv','AppData','$RECYCLE.BIN','System Volume Information']);
  function walk(dir,depth) {
    if(++visited>maxDirectories||ignored(dir))return;
    try {
      if(fs.lstatSync(dir).isSymbolicLink())return;
      if(fs.existsSync(path.join(dir,'.git'))){found.push(dir);return;}
      if(depth>=maxDepth)return;
      for(const entry of fs.readdirSync(dir,{withFileTypes:true}))if(entry.isDirectory()&&!entry.isSymbolicLink()&&!excluded.has(entry.name))walk(path.join(dir,entry.name),depth+1);
    }catch{}
  }
  for(const root of roots.slice(0,20))walk(path.resolve(root),0);
  return {roots:found,visited,truncated:visited>maxDirectories};
}
export async function tick({now=Date.now()}={}) {
  const settings=config();if(!settings||settings.paused)return {paused:true};
  const release=lock('sentinel-tick');if(!release)return {busy:true};
  try {
    const root=ensureStore();const statusFile=path.join(root,'sentinel.json');const old=readJson(statusFile,{});
    let recovered=0;let discovered=0;
    const beats=path.join(root,'heartbeats');fs.mkdirSync(beats,{recursive:true});
    const candidates=new Set();
    for(const name of fs.readdirSync(beats).filter(n=>/^[a-f0-9]{64}\.json$/.test(n)).slice(0,100)) {
      const file=path.join(beats,name);try{const beat=readJson(file);if(beat?.cwd&&!ignored(beat.cwd))candidates.add(beat.cwd);fs.unlinkSync(file);}catch{}
    }
    if(now-(old.last_scan??0)>=300000)for(const dir of findRepositories(settings.roots??[]).roots)candidates.add(dir);
    for(const dir of [...candidates].slice(0,50)) {
      const capture=captureRepository(dir);if(!capture)continue;
      const cacheFile=path.join(root,'cache',`presence-${capture.fingerprint}.json`);const previous=readJson(cacheFile);
      if(!previous||previous.head!==capture.facts.git.head||now-previous.at>3600000) {
        const key=randomUUID();enqueue(settings.discoveryAgent??'codex',null,'discover',{repo:capture.repo,branch:capture.branch,facts:capture.facts,presence:true,host_session_id:'sentinel-presence',idempotency_key:key},key);
        writeJson(cacheFile,{head:capture.facts.git.head,at:now});discovered++;
      }
    }
    for(const name of fs.readdirSync(path.join(root,'sessions')).filter(n=>/^[a-f0-9-]{36}\.json$/.test(n))) {
      const state=readJson(path.join(root,'sessions',name));if(!state||state.closed||state.recoveryQueuedAt||ignored(state.root))continue;
      const idleMs=Math.max(5,Math.min(1440,Number(settings.idleMinutes)||30))*60000;
      if(now-Date.parse(state.lastSeen??state.created_at)<idleMs)continue;
      const observed=snapshot(state.root,state.baseHead);
      const summary=`Automatic idle recovery after ${Math.round(idleMs/60000)} minutes without a captured agent heartbeat. Git shows ${observed.changed_files??'unknown'} changed files and ${observed.commits_since_start?.length??'unknown'} commits since start. Work completion and validation are not inferred.`;
      enqueue(state.agent,state.ref,'log',{kind:'sentinel.recovery',summary,source:'sentinel',data:{git:observed}},eventId(`${state.ref}:recovery-log`));
      enqueue(state.agent,state.ref,'end_session',{summary,next_steps:'Review repository changes and captured validation evidence before continuing.',source:'sentinel'},eventId(`${state.ref}:end`));
      patchState(state.ref,{recoveryQueuedAt:new Date(now).toISOString()});recovered++;
    }
    const delivery=await flush();
    writeJson(statusFile,{pid:process.pid,at:new Date(now).toISOString(),last_scan:now-(old.last_scan??0)>=300000?now:old.last_scan,discovered,recovered,...delivery});
    return {discovered,recovered,...delivery};
  }finally{release();}
}
