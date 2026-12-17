import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {collectContext,contextPathAllowed} from '../../tools/superior-agent/src/context.mjs';
import {repositoryContextSchema} from '../../lib/superior/context';
import {atlasProjects} from '../../lib/superior/atlas';
import {ensureStore,writeJson,sessionFile,readJson} from '../../tools/superior-agent/src/store.mjs';
import {enqueue,flush} from '../../tools/superior-agent/src/queue.mjs';
import {end} from '../../tools/superior-agent/src/hooks.mjs';
import {tick} from '../../tools/superior-agent/src/sentinel.mjs';
import {redactSecrets} from '../../tools/superior-agent/src/shared.mjs';

test('tracked context redacts secrets, excludes private paths and preserves source candidates without claiming tasks',t=>{
  assert.equal(redactSecrets('embeddedsk-'+'a'.repeat(24)),'embedded[REDACTED]');
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'superior-context-'));
  t.after(()=>{assert.equal(path.dirname(root),os.tmpdir());assert.ok(path.basename(root).startsWith('superior-context-'));fs.rmSync(root,{recursive:true,force:true});});
  execFileSync('git',['init',root],{stdio:'ignore'});
  fs.writeFileSync(path.join(root,'README.md'),'# Example\n\n- [ ] Confirm deployment\nAPI_KEY=sk_live_'+'a'.repeat(30)+'\nhttps://user:password@example.com/private\n');
  fs.writeFileSync(path.join(root,'package.json'),JSON.stringify({name:'example',scripts:{build:'echo do-not-run'},dependencies:{next:'1.0'}}));
  fs.writeFileSync(path.join(root,'AGENTS.md'),'Do not collect these instructions');fs.writeFileSync(path.join(root,'.env'),'TOP_SECRET=not-for-capture');
  execFileSync('git',['-C',root,'add','.'],{stdio:'ignore'});
  const context=repositoryContextSchema.parse(collectContext(root));
  assert.equal(context.documents.length,1);assert.equal(context.candidates[0].line,3);assert.equal(context.candidates[0].text,'Confirm deployment');
  assert.deepEqual(context.packages[0].scripts,['build']);assert.ok(!JSON.stringify(context).includes('do-not-run'));assert.ok(!JSON.stringify(context).includes('password@example'));assert.ok(!JSON.stringify(context).includes('TOP_SECRET'));assert.ok(!JSON.stringify(context).includes('sk_live_'));
  assert.equal(context.digest,collectContext(root).digest);
  fs.writeFileSync(path.join(root,'README.md'),'# Changed\n');assert.notEqual(context.digest,collectContext(root).digest);assert.equal(collectContext(root).candidates.length,0);
  for(const name of ['.codex/memories/README.md','.tmp/README.md','docs/credentials.md','../README.md','docs/auth.json'])assert.equal(contextPathAllowed(name),false);
});

test('atlas keeps source coverage separate from claims, verified delivery and missing data',()=>{
  const projects=atlasProjects([{id:'p',name:'Project',description:'',status:'draft'}],[],[
    {project_id:'p',kind:'task',status:'done',verification_status:'claimed_done',weight:5},
    {project_id:'p',kind:'task',status:'done',verification_status:'verified',weight:2},
    {project_id:'p',kind:'risk',status:'done',verification_status:'claimed_done',weight:9},
  ],[]);
  assert.equal(projects[0].indexed,false);assert.equal(projects[0].observedAt,null);assert.equal(projects[0].verified,2);assert.equal(projects[0].total,7);assert.equal(projects[0].risks,1);assert.equal(projects[0].open,1);
});

test('queue skips blocked and deferred records without starving a later eligible event; closure requires a receipt',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'superior-context-queue-'));const old=process.env.SUPERIOR_HOME;const token=process.env.SUPERIOR_TOKEN_CODEX;const fetchBefore=globalThis.fetch;
  process.env.SUPERIOR_HOME=root;process.env.SUPERIOR_TOKEN_CODEX='spr_codex_'+'x'.repeat(43);
  t.after(()=>{globalThis.fetch=fetchBefore;if(old===undefined)delete process.env.SUPERIOR_HOME;else process.env.SUPERIOR_HOME=old;if(token===undefined)delete process.env.SUPERIOR_TOKEN_CODEX;else process.env.SUPERIOR_TOKEN_CODEX=token;assert.equal(path.dirname(root),os.tmpdir());fs.rmSync(root,{recursive:true,force:true});});
  ensureStore();writeJson(path.join(root,'config.json'),{url:'http://127.0.0.1:9'});
  end({session_id:'unmatched-non-repository',cwd:root},'codex');assert.equal(fs.readdirSync(path.join(root,'spool')).length,0);
  for(let i=0;i<5;i++){const blocked=enqueue('codex',null,'log',{summary:'Blocked'});writeJson(path.join(root,'spool',blocked.id+'.jsonl'),{...blocked,created_at:'2020-01-01T00:00:00Z'});}
  const ref=randomUUID();const remote=randomUUID();writeJson(sessionFile(ref),{ref,root,remoteSessionId:remote,closed:false});
  const later=enqueue('codex',ref,'log',{kind:'fixture',summary:'Eligible'});let requests=0;
  globalThis.fetch=async()=>{requests++;return Response.json({data:{ok:true}});};
  const result=await flush({maxEntries:1});assert.equal(result.sent,1);assert.equal(requests,1);assert.equal(result.blocked,5);assert.equal(fs.existsSync(path.join(root,'spool',later.id+'.jsonl')),false);
  const ending=enqueue('codex',ref,'end_session',{summary:'Claimed completion',next_steps:'Review'});await flush({maxEntries:1});assert.equal(readJson(sessionFile(ref)).closed,false);assert.ok(fs.existsSync(path.join(root,'spool',ending.id+'.jsonl')));
});

test('sentinel rotates through cached repository discovery beyond one capture batch',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'superior-context-rotation-'));const old=process.env.SUPERIOR_HOME;const token=process.env.SUPERIOR_TOKEN_CODEX;const before=globalThis.fetch;
  process.env.SUPERIOR_HOME=path.join(root,'profile');process.env.SUPERIOR_TOKEN_CODEX='spr_codex_'+'x'.repeat(43);
  t.after(()=>{globalThis.fetch=before;if(old===undefined)delete process.env.SUPERIOR_HOME;else process.env.SUPERIOR_HOME=old;if(token===undefined)delete process.env.SUPERIOR_TOKEN_CODEX;else process.env.SUPERIOR_TOKEN_CODEX=token;assert.equal(path.dirname(root),os.tmpdir());fs.rmSync(root,{recursive:true,force:true});});
  for(let i=0;i<10;i++)execFileSync('git',['init',path.join(root,`repo-${i}`)],{stdio:'ignore'});
  ensureStore();writeJson(path.join(process.env.SUPERIOR_HOME,'config.json'),{url:'http://127.0.0.1:9',roots:[root]});
  const seen=new Set<string>();globalThis.fetch=async(_url,init)=>{const body=JSON.parse(String(init?.body));seen.add(body.repo.name);return Response.json({data:{project_id:randomUUID(),repo_id:randomUUID(),session_id:null}});};
  const now=Date.now();await tick({now});await tick({now:now+30000});assert.equal(seen.size,10);
});
