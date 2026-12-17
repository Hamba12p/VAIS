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
  const found=[];let visited=0;let depthLimited=0;const inaccessible=[];const seen=new Set();
  const excluded=new Set(['node_modules','.git','.next','dist','build','.venv','AppData','$RECYCLE.BIN','System Volume Information','vendor','Windows','Program Files','Program Files (x86)']);
  function walk(dir,depth) {
    if(++visited>maxDirectories||ignored(dir))return;
    try {
      if(fs.lstatSync(dir).isSymbolicLink())return;
      const real=fs.realpathSync(dir);const identity=process.platform==='win32'?real.toLowerCase():real;if(seen.has(identity))return;seen.add(identity);
      if(fs.existsSync(path.join(dir,'.git'))){found.push(dir);return;}
      if(depth>=maxDepth){depthLimited++;return;}
      for(const entry of fs.readdirSync(dir,{withFileTypes:true}))if(entry.isDirectory()&&!entry.isSymbolicLink()&&!entry.name.startsWith('.')&&!excluded.has(entry.name))walk(path.join(dir,entry.name),depth+1);
    }catch{inaccessible.push(dir);}
  }
  for(const root of roots.slice(0,20))walk(path.resolve(root),0);
  return {roots:found,visited,depthLimited,inaccessible,truncated:visited>maxDirectories||roots.length>20};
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
    const scanDue=now-(old.last_scan??0)>=300000;
    let repositoryRoots=old.repository_roots??[];let scanTruncated=old.scan_truncated??false;
    if(scanDue){
      const scans=(settings.roots??[]).slice(0,20).map(dir=>findRepositories([dir],{maxDepth:Math.min(8,Math.max(1,Number(settings.scanDepth)||4)),maxDirectories:Math.min(12000,Math.max(100,Number(settings.scanDirectoryLimit)||2000))}));
      repositoryRoots=[...new Set(scans.flatMap(scan=>scan.roots))].slice(0,2000);scanTruncated=scans.some(scan=>scan.truncated)||(settings.roots??[]).length>20;
    }
    for(const dir of repositoryRoots)candidates.add(dir);
    const ordered=[...candidates].sort();const cursor=Number(old.scan_cursor??0)%Math.max(1,ordered.length);const selected=[...ordered.slice(cursor),...ordered.slice(0,cursor)].slice(0,8);
    for(const dir of selected) {
      const capture=captureRepository(dir);if(!capture)continue;
      const cacheFile=path.join(root,'cache',`presence-${capture.fingerprint}.json`);const previous=readJson(cacheFile);
      const receipt=readJson(path.join(root,'cache',`discovery-${capture.fingerprint}.json`));const primary=receipt?.primary_root;
      if(primary&&primary!==dir&&fs.existsSync(primary)&&!ignored(primary)&&(primary.length<dir.length||(primary.length===dir.length&&primary.localeCompare(dir)<0)))continue;
      if(!previous||previous.head!==capture.facts.git.head||previous.context_digest!==capture.facts.context?.digest||now-previous.at>3600000) {
        const key=randomUUID();enqueue(settings.discoveryAgent??'codex',null,'discover',{repo:capture.repo,branch:capture.branch,facts:capture.facts,presence:true,host_session_id:'sentinel-presence',idempotency_key:key},key,dir);
        writeJson(cacheFile,{head:capture.facts.git.head,context_digest:capture.facts.context?.digest,at:now});discovered++;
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
    writeJson(statusFile,{pid:process.pid,at:new Date().toISOString(),repository_roots:repositoryRoots,scan_truncated:scanTruncated,scan_cursor:ordered.length?(cursor+selected.length)%ordered.length:old.scan_cursor??0,last_scan:scanDue?now:old.last_scan,discovered,recovered,...delivery});
    return {discovered,recovered,...delivery};
  }finally{release();}
}
