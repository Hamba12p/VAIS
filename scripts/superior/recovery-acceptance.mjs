import fs from 'node:fs';
import path from 'node:path';
import { spawn,execFileSync } from 'node:child_process';
import { config,ensureStore,readJson,writeJson,profileRoot,tokenFor } from '../../tools/superior-agent/src/store.mjs';
import { tick } from '../../tools/superior-agent/src/sentinel.mjs';
const fixture=JSON.parse(fs.readFileSync('.tmp/native-acceptance.json','utf8'));const settings=config();const before=process.env.SUPERIOR_HOME;
const root=path.resolve('.tmp','recovery-profile');process.env.SUPERIOR_HOME=root;ensureStore();writeJson(path.join(root,'config.json'),{...settings,roots:[],idleMinutes:30});
const env={...process.env,SUPERIOR_HOME:root,SUPERIOR_TOKEN_COPILOT:tokenFor('copilot')};for(const name of ['SUPABASE_SERVICE_ROLE_KEY','SUPABASE_ACCESS_TOKEN','SUPABASE_DB_URL','CRON_SECRET','GITHUB_WEBHOOK_SECRET','ANTHROPIC_API_KEY','ghpat'])delete env[name];
const out=fs.openSync('.tmp/native-killed.log','w',0o600);const started=Date.now();const child=spawn(process.execPath,[path.join(process.env.APPDATA,'npm/node_modules/@github/copilot/npm-loader.js'),'-p','This is a controlled recovery test. Reuse the Superior hook session and read its brief. Do not modify files or end the session; wait for the test controller.','--allow-tool','superior','--disable-builtin-mcps','--no-ask-user','--no-remote-export','--log-level','none','--max-ai-credits','30'],{cwd:fixture.root,env,windowsHide:true,stdio:['ignore',out,out]});
let state;try {
  for(let i=0;i<45;i++) {
    state=fs.readdirSync(path.join(root,'sessions')).filter(n=>n.endsWith('.json')).map(n=>readJson(path.join(root,'sessions',n))).find(s=>Date.parse(s.created_at)>=started&&s.remoteSessionId&&!s.closed);
    if(state)break;await new Promise(resolve=>setTimeout(resolve,1000));
  }
  if(!state)throw new Error('Native session-start hook was not observed');
  execFileSync('taskkill',['/PID',String(child.pid),'/T','/F'],{stdio:'ignore',windowsHide:true});
  const file=path.join(root,'sessions',`${state.ref}.json`);writeJson(file,{...readJson(file),lastSeen:new Date(Date.now()-31*60000).toISOString()});
  const result=await tick();const recovered=readJson(file);if(!recovered.closed)throw new Error('Sentinel did not close the killed fixture session');
  const evidence={nativeProcessKilled:true,sessionId:state.remoteSessionId,idleExpiryAccelerated:true,sentinelClosed:true,result};fs.writeFileSync('.tmp/recovery-evidence.json',JSON.stringify(evidence,null,2));console.log(JSON.stringify(evidence));
}finally{try{execFileSync('taskkill',['/PID',String(child.pid),'/T','/F'],{stdio:'ignore',windowsHide:true});}catch{}fs.closeSync(out);if(before===undefined)delete process.env.SUPERIOR_HOME;else process.env.SUPERIOR_HOME=before;}
