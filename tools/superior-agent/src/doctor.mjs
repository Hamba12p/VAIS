import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { config,profileRoot,readJson,tokenFor } from './store.mjs';
import { gatewayFetch } from './transport.mjs';
export async function doctor({live=true}={}) {
  const checks=[];const add=(name,ok,detail)=>checks.push({name,ok,detail});
  add('node',Number(process.versions.node.split('.')[0])>=20,process.versions.node);
  let settings;try{settings=config();add('configuration',Boolean(settings),'Valid service origin and local configuration');}catch{add('configuration',false,'Invalid local configuration');}
  const root=profileRoot();const codex=process.env.CODEX_HOME||path.join(os.homedir(),'.codex');const copilot=process.env.COPILOT_HOME||path.join(os.homedir(),'.copilot');
  for(const [name,file,marker] of [['Codex hooks',path.join(codex,'hooks.json'),'superior-hook'],['Copilot hooks',path.join(copilot,'hooks','superior.json'),'superior-hook'],['Codex MCP',path.join(codex,'config.toml'),'bearer_token_env_var = "SUPERIOR_TOKEN_CODEX"'],['Copilot MCP',path.join(copilot,'mcp-config.json'),'SUPERIOR_TOKEN_COPILOT']]) {
    let ok=false;try{const text=fs.readFileSync(file,'utf8');ok=text.includes(marker)||(name.endsWith('MCP')&&text.includes('superior-mcp.mjs'));}catch{}add(name,ok,'Definition presence only; host execution requires a native session');
  }
  for(const agent of ['codex','copilot']) {
    let token;try{token=tokenFor(agent);add(`${agent} token`,true,'Present; value hidden');}catch{add(`${agent} token`,false,'Missing scoped token');}
    if(live&&token&&settings) {
      try {
        const response=await gatewayFetch(new URL('/api/superior/mcp',settings.url),{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json','MCP-Protocol-Version':'2025-11-25'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list',params:{}}),redirect:'error',signal:AbortSignal.timeout(10000)});
        const body=await response.json();add(`${agent} live gateway`,response.ok&&Array.isArray(body.result?.tools),`HTTP ${response.status}; ${body.result?.tools?.length??0} tools`);
      }catch{add(`${agent} live gateway`,false,'Connection failed or timed out');}
    }
  }
  try{const active=execFileSync('git',['config','--global','--path','--get','core.hooksPath'],{encoding:'utf8',windowsHide:true}).trim();add('Git hook chain',path.resolve(active)===path.join(root,'git-hooks')&&Boolean(readJson(path.join(root,'git-hooks.json'))),'Global chain configuration');}catch{add('Git hook chain',false,'Not installed');}
  const state=readJson(path.join(root,'sentinel.json'));add('sentinel heartbeat',Boolean(state&&Date.now()-Date.parse(state.at)<120000),state?.at??'No successful cycle recorded');
  for(const name of ['spool','dead-letter']) {let count=0;try{count=fs.readdirSync(path.join(root,name)).filter(n=>n.endsWith('.jsonl')).length;}catch{}add(name,name!=='dead-letter'||count===0,`${count} queued entries`);}
  add('pause',!settings?.paused,settings?.paused?'Telemetry is paused':'Telemetry is enabled');
  if(process.platform==='win32') {
    try{execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',"$ErrorActionPreference='Stop'; Get-ScheduledTask -TaskName 'Superior Sentinel' | Select-Object -ExpandProperty State"],{windowsHide:true,stdio:['ignore','pipe','ignore']});add('logon task',true,'Registered for current-user operation');}catch{add('logon task',false,'Scheduled task is absent or inaccessible');}
  }
  return {ok:checks.every(c=>c.ok),checks,hostTrust:'Codex /hooks trust and native-agent execution are separate acceptance checks.'};
}
