import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes,randomUUID,createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { config,ensureStore,tokenFor,writeJson,stateForHost } from './store.mjs';
import { configureHosts } from './configure-hosts.mjs';
import { installHooks } from './install-hooks.mjs';
import { installGitHooks } from './git-hooks.mjs';
import { start,end } from './hooks.mjs';
import { flush } from './queue.mjs';
const bin=fileURLToPath(new URL('../bin/',import.meta.url));
const scopes=['session:write','discover:write','items:write','brief:read','log:write','assets:write','profile:write'];
export async function initialize({url=process.env.SUPERIOR_URL,cwd=process.cwd(),roots=[cwd],skipTask=false}={}) {
  if(!url)throw new Error('Set SUPERIOR_URL before installation.');
  const parsed=new URL(url);if(parsed.username||parsed.password||(parsed.protocol!=='https:'&&!(parsed.protocol==='http:'&&['localhost','127.0.0.1'].includes(parsed.hostname))))throw new Error('Use HTTPS or local HTTP.');
  const root=ensureStore();const tokens={};
  for(const actor of ['codex','copilot']) {
    const name=`SUPERIOR_TOKEN_${actor.toUpperCase()}`;let token;try{token=tokenFor(actor);}catch{}
    if(!token) {
      const supabaseUrl=process.env.NEXT_PUBLIC_SUPABASE_URL;const service=process.env.SUPABASE_SERVICE_ROLE_KEY;const owner=process.env.OWNER_UID;
      if(!supabaseUrl||!service||!owner)throw new Error('Provide scoped tokens or local Supabase service credentials and OWNER_UID for initial provisioning.');
      token=`spr_${actor}_${randomBytes(32).toString('base64url')}`;
      const response=await fetch(new URL('/rest/v1/superior_agent_tokens',supabaseUrl),{method:'POST',headers:{apikey:service,Authorization:`Bearer ${service}`,'Content-Type':'application/json'},body:JSON.stringify({name:`${actor} on ${process.env.COMPUTERNAME??'local workstation'}`,actor,owner_uid:owner,token_hash:createHash('sha256').update(token).digest('hex'),scopes,expires_at:new Date(Date.now()+90*86400000).toISOString()}),signal:AbortSignal.timeout(15000)});
      if(!response.ok)throw new Error(`Token provisioning failed: HTTP ${response.status}`);
    }
    tokens[name]=token;process.env[name]=token;
  }
  if(process.platform==='win32')execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-File',path.join(bin,'register-user.ps1')],{input:JSON.stringify({...tokens,SUPERIOR_URL:parsed.origin,SUPERIOR_HOME:root}),windowsHide:true,stdio:['pipe','pipe','pipe']});
  writeJson(path.join(root,'config.json'),{...(config()??{}),version:1,url:parsed.origin,roots:roots.map(r=>path.resolve(r)),idleMinutes:30,discoveryAgent:'codex'});
  const hosts=configureHosts({url:parsed.origin,cwd,transport:config()?.mcpTransport??'http'});installHooks(hosts);installGitHooks();
  if(process.platform==='win32'&&!skipTask) {
    const quote=value=>`'${value.replaceAll("'","''")}'`;const launcher=path.join(root,'sentinel.ps1');
    fs.writeFileSync(launcher,`$env:SUPERIOR_HOME = ${quote(root)}\n& ${quote(process.execPath)} ${quote(path.join(bin,'superior-sentinel.mjs'))}\nexit $LASTEXITCODE\n`,{mode:0o600});
    execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-File',path.join(bin,'register-task.ps1')],{input:JSON.stringify({launcher}),windowsHide:true,stdio:['pipe','pipe','pipe']});
  }
  const session_id=`superior-install-${randomUUID()}`;await start({session_id,cwd},'codex');end({session_id,cwd},'codex');const delivery=await flush();
  const state=stateForHost(`codex:${session_id}`);
  return {installed:true,connected:Boolean(state?.remoteSessionId),projectId:state?.projectId??null,url:parsed.origin,queue:delivery,codexTrust:'Review the installed definitions in Codex /hooks. Host trust settings were not changed.',restart:'Restart agent hosts to inherit scoped user environment variables.'};
}
