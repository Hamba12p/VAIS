import fs from 'node:fs';
import path from 'node:path';
import { spawn,execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { tokenFor,config } from '../../tools/superior-agent/src/store.mjs';
const mode=process.argv[2]??'codex';if(!['codex','copilot'].includes(mode))throw new Error('Choose codex or copilot');
const manifestFile='.tmp/native-acceptance.json';let fixture;
if(fs.existsSync(manifestFile))fixture=JSON.parse(fs.readFileSync(manifestFile,'utf8'));
else {
  const root=path.resolve('.tmp',`native-${randomUUID().slice(0,8)}`);fs.mkdirSync(root,{recursive:true});fs.mkdirSync(path.join(root,'empty-hooks'));
  const git=(...args)=>execFileSync('git',['-c',`core.hooksPath=${path.join(root,'empty-hooks')}`,'-c','commit.gpgsign=false',...args],{cwd:root,stdio:'ignore'});
  git('init');git('config','user.name','Superior acceptance');git('config','user.email','acceptance@example.invalid');
  fs.writeFileSync(path.join(root,'package.json'),JSON.stringify({private:true,scripts:{test:'node --test acceptance.test.cjs'}}));fs.writeFileSync(path.join(root,'acceptance.test.cjs'),"const {test}=require('node:test');const assert=require('node:assert/strict');test('scratch acceptance',()=>assert.equal(2+2,4));\n");git('add','.');git('commit','-m','Superior acceptance fixture');
  fixture={root,marker:`acceptance-${randomUUID()}`,rootSha:git('rev-list','--max-parents=0','HEAD')};delete fixture.rootSha;fs.writeFileSync(manifestFile,JSON.stringify(fixture));
}
const env={...process.env,SUPERIOR_TOKEN_CODEX:tokenFor('codex'),SUPERIOR_TOKEN_COPILOT:tokenFor('copilot')};
for(const name of ['SUPABASE_SERVICE_ROLE_KEY','SUPABASE_ACCESS_TOKEN','SUPABASE_DB_URL','CRON_SECRET','GITHUB_WEBHOOK_SECRET','ANTHROPIC_API_KEY','ghpat'])delete env[name];
const prompt=`This is a bounded Superior integration acceptance test in this scratch repository only. Do not modify files or use other services. Use Superior MCP. Reuse a session from hook context, or use superior-tool begin if the host does not expose MCP. Get the project brief. ${mode==='copilot'?`Read the previous Codex handoff and mention whether it contains ${fixture.marker}.`:''} Run exactly npm test as a separate shell command with no other commands appended. Do not inspect files or run optional profiling. Record the actual result with Superior log and end_session. Your handoff must contain ${fixture.marker} and a concrete next step. Never claim hooks ran unless the supplied hook context proves it. Final answer: only whether MCP, the test command and handoff succeeded. Use no em dashes.`;
const npmRoot=path.join(process.env.APPDATA,'npm','node_modules');const executable=mode==='codex'?path.join(npmRoot,'@openai','codex','bin','codex.js'):path.join(npmRoot,'@github','copilot','npm-loader.js');
const args=mode==='codex'?[executable,'--no-daemon','-a','never','-c','mcp_servers.superior.enabled=true','-c','mcp_servers.superior.required=true','exec','--sandbox','workspace-write','--json','-']:[executable,'-p',prompt,'--allow-tool','superior','--allow-tool','shell(npm test)','--allow-tool','shell(superior-tool:*)','--disable-builtin-mcps','--no-ask-user','--no-remote-export','--log-level','none','--max-ai-credits','30'];
const output=fs.openSync(`.tmp/native-${mode}.log`,'w',0o600);
const child=spawn(process.execPath,args,{cwd:fixture.root,env,windowsHide:true,stdio:[mode==='codex'?'pipe':'ignore',output,output]});if(mode==='codex')child.stdin.end(prompt);
const timer=setTimeout(()=>{if(process.platform==='win32')execFileSync('taskkill',['/PID',String(child.pid),'/T','/F'],{stdio:'ignore',windowsHide:true});else child.kill('SIGTERM');},180000);
const code=await new Promise(resolve=>{child.on('exit',resolve);child.on('error',()=>resolve(1));});clearTimeout(timer);fs.closeSync(output);
const result={agent:mode,exit:code,fixture:fixture.root,log:`.tmp/native-${mode}.log`,gateway:config().url};fs.writeFileSync(`.tmp/native-result-${mode}.json`,JSON.stringify(result));console.log(JSON.stringify(result));process.exitCode=code??1;
