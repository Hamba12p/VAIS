import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { captureRepository } from '../../tools/superior-agent/src/facts.mjs';
import { validationFromEvent,end } from '../../tools/superior-agent/src/hooks.mjs';
import { installHooks } from '../../tools/superior-agent/src/install-hooks.mjs';
import { ensureStore,writeJson,profileRoot,sessionFile,digest } from '../../tools/superior-agent/src/store.mjs';
import { enqueue,flush } from '../../tools/superior-agent/src/queue.mjs';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { factsSchema } from '../../lib/superior/discovery';
function temporary(t: {after: (fn:()=>void)=>void}, prefix:string) {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),prefix));
  t.after(()=>{const resolved=path.resolve(root);assert.equal(path.dirname(resolved),path.resolve(os.tmpdir()));assert.ok(path.basename(resolved).startsWith('superior-'));fs.rmSync(resolved,{recursive:true,force:true});});
  return root;
}
test('capture bounds repository facts and never reads real env values or linked files',t=>{
  const root=temporary(t,'superior-facts-');
  const git=(...args:string[])=>execFileSync('git',['-c','core.hooksPath='+path.join(root,'empty-hooks'),'-c','commit.gpgsign=false',...args],{cwd:root,stdio:'ignore'});
  git('init');fs.mkdirSync(path.join(root,'empty-hooks'));git('config','user.name','Superior verification');git('config','user.email','verify@example.invalid');
  const secret='sk-proj-'+'x'.repeat(32);
  fs.writeFileSync(path.join(root,'README.md'),`Project notes ${secret}`);fs.writeFileSync(path.join(root,'.env.local'),`PRIVATE_REAL_VALUE=${secret}`);fs.writeFileSync(path.join(root,'.env.example'),'PUBLIC_API_URL=example\nAPI_KEY=example');
  fs.writeFileSync(path.join(root,'package.json'),JSON.stringify({dependencies:{next:'1',react:'1'}}));git('add','README.md','package.json','.env.example');git('commit','-m','Verification fixture');
  const outside=temporary(t,'superior-outside-');fs.writeFileSync(path.join(outside,'PRIVATE_LINK_VALUE.txt'),secret);fs.symlinkSync(outside,path.join(root,'linked-docs'),process.platform==='win32'?'junction':'dir');
  const result=captureRepository(root)!;const facts=factsSchema.parse(result.facts);assert.ok(result.repo.root_commit_sha);assert.deepEqual(facts.env_names,['API_KEY','PUBLIC_API_URL']);
  assert.ok(!JSON.stringify(result).includes(secret));assert.ok(!JSON.stringify(result.facts).includes('PRIVATE_REAL_VALUE'));
  assert.ok(!JSON.stringify(result.facts).includes('PRIVATE_LINK_VALUE'));
  fs.writeFileSync(path.join(root,'.superior-ignore'),'');assert.equal(captureRepository(root),null);
});
test('validation capture records explicit exit codes, not successful tool envelopes',()=>{
  const event={toolName:'powershell',toolArgs:{command:'npm test'},toolResult:{resultType:'success',textResultForLlm:'Tests ran'}};
  assert.equal(validationFromEvent(event)?.exit_code,null);
  assert.equal(validationFromEvent({...event,toolResult:{textResultForLlm:'Process exited with code 1'}})?.exit_code,1);
  assert.equal(validationFromEvent({tool_name:'view',tool_input:{command:'npm test'}}),null);
});
test('session end writes locally without network and global pause stops delivery',async t=>{
  const old=process.env.SUPERIOR_HOME;const root=temporary(t,'superior-profile-');process.env.SUPERIOR_HOME=root;
  try {
    ensureStore();writeJson(path.join(root,'config.json'),{url:'http://127.0.0.1:9',paused:false});
    const ref='11111111-1111-4111-8111-111111111111';writeJson(sessionFile(ref),{ref,root:'Z:\\unavailable-network-location',lastSummary:'Recorded work',remoteSessionId:'22222222-2222-4222-8222-222222222222'});writeJson(path.join(root,'hosts',`${digest('codex:fixture')}.json`),{ref});
    const began=performance.now();end({session_id:'fixture',cwd:'Z:\\unavailable-network-location'},'codex');assert.ok(performance.now()-began<1000);
    assert.equal(fs.readdirSync(path.join(profileRoot(),'spool')).length,1);
    fs.writeFileSync(path.join(root,'PAUSED'),'paused');assert.equal((await flush()).sent,0);
    assert.equal(fs.readdirSync(path.join(root,'spool')).length,1);
  } finally {if(old===undefined)delete process.env.SUPERIOR_HOME;else process.env.SUPERIOR_HOME=old;}
});
test('hook installation preserves other handlers and is idempotent',t=>{
  const root=temporary(t,'superior-hooks-');const codexRoot=path.join(root,'codex');const copilotRoot=path.join(root,'copilot');fs.mkdirSync(codexRoot);
  writeJson(path.join(codexRoot,'hooks.json'),{hooks:{Stop:[{hooks:[{type:'command',command:'existing-hook'}]}]}});
  installHooks({codexRoot,copilotRoot});installHooks({codexRoot,copilotRoot});
  const hooks=JSON.parse(fs.readFileSync(path.join(codexRoot,'hooks.json'),'utf8'));assert.equal(hooks.hooks.Stop.length,2);assert.equal(hooks.hooks.Stop[0].hooks[0].command,'existing-hook');
  const copilot=JSON.parse(fs.readFileSync(path.join(copilotRoot,'hooks','superior.json'),'utf8'));assert.equal(copilot.version,1);assert.ok(copilot.hooks.sessionEnd[0].exec);assert.equal(copilot.hooks.sessionEnd[0].timeoutSec,1);
});

test('offline queue retries registration then maps dependent events without storing credentials',async t=>{
  const oldHome=process.env.SUPERIOR_HOME;const oldToken=process.env.SUPERIOR_TOKEN_CODEX;
  const root=temporary(t,'superior-replay-');process.env.SUPERIOR_HOME=root;
  const token='spr_codex_'+'x'.repeat(43);process.env.SUPERIOR_TOKEN_CODEX=token;
  const received:Record<string,any>[]=[];let unavailable=true;
  const remote=randomUUID();const project=randomUUID();
  const server=createServer(async(req,res)=>{
    let body='';for await(const chunk of req)body+=chunk;
    assert.equal(req.headers.authorization,`Bearer ${token}`);
    if(unavailable){res.writeHead(503);res.end();return;}
    received.push(JSON.parse(body));res.setHeader('Content-Type','application/json');
    res.end(JSON.stringify(req.url?.endsWith('discover')?{data:{session_id:remote,project_id:project,repo_id:randomUUID()}}:{data:{ok:true}}));
  });
  try {
    await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));const address=server.address() as {port:number};
    ensureStore();writeJson(path.join(root,'config.json'),{url:`http://127.0.0.1:${address.port}`});
    const ref=randomUUID();writeJson(sessionFile(ref),{ref,root,remoteSessionId:null});
    const registration=enqueue('codex',ref,'discover',{idempotency_key:randomUUID(),repo:{root_commit_sha:null,remote:'',local_path_hash:'a'.repeat(64)}});
    enqueue('codex',ref,'log',{kind:'hook.stop',summary:'Captured fixture'});
    assert.equal((await flush()).sent,0);assert.equal(received.length,0);
    const queued=fs.readdirSync(path.join(root,'spool')).map(name=>fs.readFileSync(path.join(root,'spool',name),'utf8')).join('');assert.ok(!queued.includes(token));
    const file=path.join(root,'spool',`${registration.id}.jsonl`);const entry=JSON.parse(fs.readFileSync(file,'utf8'));assert.equal(entry.attempts,1);writeJson(file,{...entry,next_attempt_at:0});unavailable=false;
    await flush();await flush();assert.equal(received.length,2);assert.equal(received[1].arguments.session_id,remote);assert.equal(fs.readdirSync(path.join(root,'spool')).length,0);
  }finally {
    await new Promise<void>(resolve=>server.close(()=>resolve()));
    if(oldHome===undefined)delete process.env.SUPERIOR_HOME;else process.env.SUPERIOR_HOME=oldHome;
    if(oldToken===undefined)delete process.env.SUPERIOR_TOKEN_CODEX;else process.env.SUPERIOR_TOKEN_CODEX=oldToken;
  }
});
