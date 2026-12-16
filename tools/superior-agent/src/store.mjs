import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash,randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
export const digest=value=>createHash('sha256').update(value).digest('hex');
export const eventId=value=>digest(value).slice(0,32).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/,'$1-$2-$3-$4-$5');
export function profileRoot() {
  const root=path.resolve(process.env.SUPERIOR_HOME||path.join(os.homedir(),'.superior'));
  if(root===path.parse(root).root) throw new Error('Invalid profile directory');
  return root;
}
export function ensureStore() {
  const root=profileRoot();for(const name of ['sessions','hosts','spool','dead-letter','cache','locks']) fs.mkdirSync(path.join(root,name),{recursive:true,mode:0o700});return root;
}
export function readJson(file,fallback=null) {
  if(!fs.existsSync(file)) return fallback;
  const stat=fs.lstatSync(file);if(!stat.isFile()||stat.isSymbolicLink()||stat.size>1048576) throw new Error('Invalid local state file');
  return JSON.parse(fs.readFileSync(file,'utf8'));
}
export function writeJson(file,value) {
  fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700});const temp=`${file}.${randomUUID()}.tmp`;
  fs.writeFileSync(temp,JSON.stringify(value),{mode:0o600});fs.renameSync(temp,file);
}
export function config() {
  const root=profileRoot();const value=readJson(path.join(root,'config.json'));
  if(!value) return null;
  const url=new URL(value.url);
  if(url.username||url.password||(url.protocol!=='https:'&&!(url.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname)))) throw new Error('Invalid Superior URL');
  return {...value,url:url.origin,paused:Boolean(value.paused)||fs.existsSync(path.join(root,'PAUSED'))};
}
export function tokenFor(agent) {
  const name=agent==='codex'?'SUPERIOR_TOKEN_CODEX':'SUPERIOR_TOKEN_COPILOT';
  let value=process.env[name];
  if(!value&&process.platform==='win32') {
    try {value=execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',`[Environment]::GetEnvironmentVariable('${name}','User')`],{encoding:'utf8',timeout:1500,windowsHide:true,stdio:['ignore','pipe','ignore']}).trim();}catch{}
  }
  if(!value||!new RegExp(`^spr_${agent}_[A-Za-z0-9_-]{43}$`).test(value)) throw new Error('Agent token is not configured');
  return value;
}
export function sessionFile(ref) {if(!/^[a-f0-9-]{36}$/.test(ref)) throw new Error('Invalid session reference');return path.join(profileRoot(),'sessions',`${ref}.json`);}
export function stateForHost(hostKey) {const pointer=readJson(path.join(profileRoot(),'hosts',`${digest(hostKey)}.json`));return pointer?readJson(sessionFile(pointer.ref)):null;}
export function lock(name) {
  const file=path.join(ensureStore(),'locks',`${digest(name)}.lock`);
  try {const fd=fs.openSync(file,'wx',0o600);fs.writeFileSync(fd,JSON.stringify({pid:process.pid,at:Date.now()}));fs.closeSync(fd);return ()=>{try{fs.unlinkSync(file);}catch{}};}
  catch(error) {
    if(error.code!=='EEXIST') throw error;
    let old;try{old=readJson(file);}catch{if(Date.now()-fs.statSync(file).mtimeMs>120000){fs.unlinkSync(file);return lock(name);}return null;}
    if(!old)return null;
    let alive=true;try{process.kill(old.pid,0);}catch(e){if(e.code==='ESRCH') alive=false;}
    if((!alive&&Date.now()-old.at>30000)||Date.now()-old.at>120000) {fs.unlinkSync(file);return lock(name);}
    return null;
  }
}
export function patchState(ref,patch) {
  const release=lock(`session:${ref}`);if(!release) return false;
  try {const current=readJson(sessionFile(ref));if(!current) return false;writeJson(sessionFile(ref),{...current,...patch});return true;}finally{release();}
}
export function markRemoteClosed(agent,sessionId) {
  const dir=path.join(profileRoot(),'sessions');
  if(!fs.existsSync(dir))return;
  for(const name of fs.readdirSync(dir)) {
    if(!/^[a-f0-9-]{36}\.json$/.test(name))continue;
    const ref=name.slice(0,-5);
    let state;
    try {state=readJson(sessionFile(ref));}catch{continue;}
    if(state?.agent!==agent||state.remoteSessionId!==sessionId)continue;
    if(!state.closed&&!patchState(ref,{closed:true}))throw new Error('Session state is busy');
    return;
  }
}
export function ignored(root) {
  let cursor=path.resolve(root);
  while(true) {if(fs.existsSync(path.join(cursor,'.superior-ignore'))) return true;const parent=path.dirname(cursor);if(parent===cursor) return false;cursor=parent;}
}
