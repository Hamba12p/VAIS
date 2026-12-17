import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { randomUUID,createHmac } from 'node:crypto';
import { execFileSync,spawnSync } from 'node:child_process';
import { configureHosts } from '../../tools/superior-agent/src/configure-hosts.mjs';
import { installGitHooks } from '../../tools/superior-agent/src/git-hooks.mjs';
import { findRepositories,tick } from '../../tools/superior-agent/src/sentinel.mjs';
import { ensureStore,writeJson,sessionFile,readJson } from '../../tools/superior-agent/src/store.mjs';
import { validGithubSignature,githubEvent } from '../../lib/superior/github';
import { createFixture,migrateFixture } from '../../scripts/superior/database-fixture.mjs';
function temporary(t:{after:(fn:()=>void)=>void}) {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'superior-ambient-'));
  t.after(()=>{assert.equal(path.dirname(path.resolve(root)),path.resolve(os.tmpdir()));assert.ok(path.basename(root).startsWith('superior-'));fs.rmSync(root,{recursive:true,force:true});});return root;
}
test('host configuration preserves JSON comments, other MCP servers and instructions',t=>{
  const root=temporary(t);const codexRoot=path.join(root,'codex');const copilotRoot=path.join(root,'copilot');fs.mkdirSync(codexRoot);fs.mkdirSync(copilotRoot);
  const old=process.env.SUPERIOR_HOME;process.env.SUPERIOR_HOME=path.join(root,'profile');t.after(()=>{if(old===undefined)delete process.env.SUPERIOR_HOME;else process.env.SUPERIOR_HOME=old;});
  fs.writeFileSync(path.join(codexRoot,'config.toml'),'model = "existing-model"\n');fs.writeFileSync(path.join(root,'AGENTS.md'),'Existing rules\n');
  fs.writeFileSync(path.join(copilotRoot,'mcp-config.json'),'{ // keep this comment\n "mcpServers": {"existing":{"type":"http","url":"https://example.com"}}\n}');
  configureHosts({url:'https://example.com',cwd:root,codexRoot,copilotRoot});configureHosts({url:'https://example.com',cwd:root,codexRoot,copilotRoot});
  const config=fs.readFileSync(path.join(copilotRoot,'mcp-config.json'),'utf8');assert.ok(config.includes('keep this comment'));assert.ok(config.includes('existing'));assert.ok(config.includes('${SUPERIOR_TOKEN_COPILOT}'));
  assert.equal(fs.readFileSync(path.join(codexRoot,'config.toml'),'utf8').match(/\[mcp_servers.superior\]/g)?.length,1);
  assert.ok(fs.readFileSync(path.join(root,'AGENTS.md'),'utf8').startsWith('Existing rules'));
});
test('global Git hook chain preserves pre-push stdin and nonzero exit status',t=>{
  const root=temporary(t);const previous=process.env.GIT_CONFIG_GLOBAL;const home=process.env.SUPERIOR_HOME;
  process.env.GIT_CONFIG_GLOBAL=path.join(root,'gitconfig');process.env.SUPERIOR_HOME=path.join(root,'profile');
  try {
    execFileSync('git',['init',root],{stdio:'ignore'});ensureStore();writeJson(path.join(process.env.SUPERIOR_HOME,'config.json'),{url:'http://127.0.0.1:9'});
    const output=path.join(root,'received.txt');const hook=path.join(root,'.git','hooks','pre-push');
    fs.writeFileSync(hook,`#!/usr/bin/env node\nrequire('node:fs').writeFileSync(${JSON.stringify(output)},require('node:fs').readFileSync(0));process.exitCode=7;\n`,{mode:0o755});
    installGitHooks();const input=path.join(root,'stdin.txt');fs.writeFileSync(input,'refs/heads/main abc refs/heads/main def\n');
    const result=spawnSync('git',['hook','run',`--to-stdin=${input}`,'pre-push','--','origin','https://example.com'],{cwd:root,stdio:'pipe'});
    assert.equal(result.status,7);assert.equal(fs.readFileSync(output,'utf8'),fs.readFileSync(input,'utf8'));
    assert.equal(fs.readdirSync(process.env.SUPERIOR_HOME).some(n=>n.startsWith('git-input-')),false);
  }finally{if(previous===undefined)delete process.env.GIT_CONFIG_GLOBAL;else process.env.GIT_CONFIG_GLOBAL=previous;if(home===undefined)delete process.env.SUPERIOR_HOME;else process.env.SUPERIOR_HOME=home;}
});
test('sentinel finds bounded roots, respects ignore and recovers idle sessions with inferred evidence',async t=>{
  const root=temporary(t);const home=process.env.SUPERIOR_HOME;const token=process.env.SUPERIOR_TOKEN_CODEX;const fetchBefore=globalThis.fetch;
  process.env.SUPERIOR_HOME=path.join(root,'profile');process.env.SUPERIOR_TOKEN_CODEX='spr_codex_'+'x'.repeat(43);
  const requests:Record<string,any>[]=[];
  globalThis.fetch=async(_url,init)=>{const body=JSON.parse(String(init?.body));requests.push(body);return Response.json({data:body.tool==='end_session'?{session_id:body.arguments.session_id,handoff_id:randomUUID()}:{ok:true}});};
  try {
    const repo=path.join(root,'repo');fs.mkdirSync(repo);execFileSync('git',['init',repo],{stdio:['ignore','ignore','inherit']});
    assert.deepEqual(findRepositories([repo]).roots,[repo]);fs.writeFileSync(path.join(repo,'.superior-ignore'),'');assert.deepEqual(findRepositories([repo]).roots,[]);fs.unlinkSync(path.join(repo,'.superior-ignore'));
    ensureStore();writeJson(path.join(process.env.SUPERIOR_HOME,'config.json'),{url:'http://127.0.0.1:9',roots:[],idleMinutes:5});
    const ref=randomUUID();writeJson(sessionFile(ref),{ref,root:repo,agent:'codex',created_at:'2020-01-01T00:00:00Z',lastSeen:'2020-01-01T00:00:00Z',remoteSessionId:randomUUID(),baseHead:null});
    const result=await tick();assert.ok('recovered' in result);assert.equal(result.recovered,1);assert.equal(requests.length,2);assert.equal(requests[1].tool,'end_session');assert.equal(requests[1].source,'sentinel');assert.match(requests[1].arguments.summary,/not inferred/);assert.equal(readJson(sessionFile(ref)).closed,true);
    await tick();assert.equal(requests.length,2);
  }finally{globalThis.fetch=fetchBefore;if(home===undefined)delete process.env.SUPERIOR_HOME;else process.env.SUPERIOR_HOME=home;if(token===undefined)delete process.env.SUPERIOR_TOKEN_CODEX;else process.env.SUPERIOR_TOKEN_CODEX=token;}
});
test('GitHub signatures bind exact bytes and only bounded repository facts are retained',()=>{
  const bytes=Buffer.from('Hello, World!');const signature='sha256='+createHmac('sha256','fixture secret').update(bytes).digest('hex');
  assert.equal(validGithubSignature(bytes,signature,'fixture secret'),true);assert.equal(validGithubSignature(Buffer.from('changed'),signature,'fixture secret'),false);assert.equal(validGithubSignature(bytes,null,'fixture secret'),false);
  const event=githubEvent('push',{repository:{full_name:'Owner/Repo',html_url:'https://github.com/Owner/Repo'},ref:'refs/heads/main',after:'a'.repeat(40),before:'b'.repeat(40),sender:{email:'not-collected@example.com'},commits:[{message:'Not collected'}]});
  assert.equal(event?.remote,'github.com/owner/repo');assert.ok(!JSON.stringify(event).includes('not-collected'));assert.ok(!JSON.stringify(event).includes('Not collected'));
});
test('webhook storage is service-only, deduplicated, and reconciliation is inferred',async()=>{
  const db=await createFixture();
  try {
    await migrateFixture(db);const project=(await db.query<{id:string}>("insert into superior_projects(name) values('Ambient fixture') returning id")).rows[0].id;
    await db.query("insert into superior_repos(project_id,fingerprint,remote,facts) values($1,'ambient','github.com/owner/repo',$2::jsonb)",[project,JSON.stringify({git:{head:'b'.repeat(40)},observed_at:new Date().toISOString()})]);
    await db.exec('set role service_role');const delivery=randomUUID();
    const args=[delivery,'a'.repeat(64),'github.com/owner/repo','github.push','Push observed',JSON.stringify({head:'a'.repeat(40)})];
    const call=()=>db.query<{result:Record<string,unknown>}>('select superior_github_event($1,$2,$3,$4,$5,$6::jsonb) result',args);
    assert.equal((await call()).rows[0].result.recorded,true);assert.equal((await call()).rows[0].result.duplicate,true);
    args[1]='b'.repeat(64);await assert.rejects(call(),/Delivery identity conflict/);
    assert.equal((await db.query<{count:number}>('select superior_reconcile() count')).rows[0].count,1);assert.equal((await db.query<{count:number}>('select superior_reconcile() count')).rows[0].count,0);
    assert.equal((await db.query<{provenance:string}>("select provenance from superior_events where kind='reconcile.git'")).rows[0].provenance,'inferred');
    await db.exec('reset role;set role authenticated');await assert.rejects(call(),/permission denied/);
  }finally{await db.close();}
});
