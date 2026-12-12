import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFixture,migrateFixture } from '../../scripts/superior/database-fixture.mjs';
import { normaliseRemote,repoFingerprint,canonicalJson } from '../../lib/superior/repo';
import { validateRpc,ProtocolError } from '../../lib/superior/mcp-protocol';
import { gatewaySchemas,toolDefinitions } from '../../lib/superior/gateway-schema';
import { assertNoSecrets,redactValue } from '../../lib/superior/secrets';
import { boundedJson } from '../../lib/superior/http';

test('repository identity, schemas and credential handling are stable',()=>{
  assert.equal(normaliseRemote('git@github.com:Owner/Repo.git'),'github.com/owner/repo');
  assert.equal(normaliseRemote('ssh://git@github.com:22/Owner/Repo.git'),'github.com/owner/repo');
  assert.equal(normaliseRemote('github.com/owner/repo'),'github.com/owner/repo');
  assert.equal(repoFingerprint('a'.repeat(40),'git@github.com:Owner/Repo.git','1'.repeat(64)),repoFingerprint('a'.repeat(40),'https://github.com/owner/repo','2'.repeat(64)));
  assert.notEqual(repoFingerprint(null,'','1'.repeat(64)),repoFingerprint(null,'','2'.repeat(64)));
  assert.equal(canonicalJson({b:2,a:1}),canonicalJson({a:1,b:2}));
  assert.throws(()=>assertNoSecrets({note:'PASSWORD="abcdefghijk"'}),/Credential/);
  assert.deepEqual(redactValue({note:'CRON_SECRET=abcdefghijk'}),{note:'[REDACTED]'});
  assert.equal(toolDefinitions(['brief:read']).length,1);
  assert.equal(gatewaySchemas.update_item.safeParse({session_id:'11111111-1111-4111-8111-111111111111',item_id:'22222222-2222-4222-8222-222222222222',expected_updated_at:'2026-12-11T00:00:00Z',idempotency_key:'test-key-123',verification_status:'verified'}).success,false);
});
test('MCP supports both metadata eras and rejects header mismatches',()=>{
  const legacy={jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-11-25',clientInfo:{name:'test',version:'1'},capabilities:{}}};
  assert.equal(validateRpc(legacy,new Headers()).modern,false);
  const modern={jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'get_brief',arguments:{},_meta:{'io.modelcontextprotocol/protocolVersion':'2026-07-28','io.modelcontextprotocol/clientInfo':{name:'test',version:'1'},'io.modelcontextprotocol/clientCapabilities':{}}}};
  const headers=new Headers({'MCP-Protocol-Version':'2026-07-28','Mcp-Method':'tools/call','Mcp-Name':'get_brief'});
  assert.equal(validateRpc(modern,headers).modern,true);
  headers.set('Mcp-Name',`=?base64?${Buffer.from('get_brief').toString('base64')}?=`);assert.equal(validateRpc(modern,headers).modern,true);
  headers.set('Mcp-Name','wrong');assert.throws(()=>validateRpc(modern,headers),(e:unknown)=>e instanceof ProtocolError && e.rpcCode===-32020);
  assert.throws(()=>validateRpc({...legacy,id:null},new Headers()),/Invalid JSON-RPC/);
});
test('incoming JSON bodies are bounded',async()=>{
  const request=new Request('http://localhost',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({value:'x'.repeat(100)})});
  await assert.rejects(boundedJson(request,20),/too large/);
  assert.deepEqual(await boundedJson(new Request('http://localhost',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"ok":true}'})),{ok:true});
});
test('agent writes enforce token scope, idempotency, optimistic updates and revocation',async()=>{
  const db=await createFixture();const owner='11111111-1111-4111-8111-111111111111';
  try {
    await migrateFixture(db);await db.exec(`insert into auth.users values('${owner}');insert into superior_private.settings values(true,'${owner}');set role service_role;`);
    const token=await db.query<{id:string}>(`insert into superior_agent_tokens(name,token_hash,actor,owner_uid,scopes,expires_at) values('Test','hash','codex',$1,array['session:write','discover:write','items:write','brief:read','log:write'],now()+interval '1 day') returning id`,[owner]);const tokenId=token.rows[0].id;
    const call=async(op:string,args:unknown,key:string,hash='a'.repeat(64))=>(await db.query<{result:Record<string,unknown>}>('select superior_agent_call($1,$2,$3::jsonb,$4,$5) as result',[tokenId,op,JSON.stringify(args),key,hash])).rows[0].result;
    const repo={fingerprint:'f'.repeat(64),name:'Gateway project',remote:'github.com/example/repo',root_commit_sha:'a'.repeat(40),local_path_hash:'b'.repeat(64),branch:'main'};
    const start=await call('start_session',repo,'start-test-1');const repeated=await call('start_session',repo,'start-test-1');assert.deepEqual(repeated,start);
    assert.equal((await db.query('select * from superior_sessions')).rows.length,1);
    await assert.rejects(call('start_session',repo,'start-test-1','b'.repeat(64)),/Idempotency conflict/);
    const item=await call('create_item',{session_id:start.session_id,title:'Agent task',kind:'task',status:'done',verification_status:'verified'},'item-test-1');
    const stored=await db.query<{verification_status:string}>('select verification_status from superior_items where id=$1',[item.item_id]);assert.equal(stored.rows[0].verification_status,'claimed_done');
    await assert.rejects(call('update_item',{session_id:start.session_id,item_id:item.item_id,expected_updated_at:'2000-01-01T00:00:00Z',title:'Stale edit'},'update-test-1'),/Item changed/);
    const brief=await call('get_brief',{project_id:start.project_id},'');assert.ok(brief.project);
    const other=await db.query<{id:string}>("insert into superior_projects(name) values('Other project') returning id");
    await db.query('update superior_agent_tokens set project_ids=array[$1::uuid] where id=$2',[other.rows[0].id,tokenId]);
    await assert.rejects(call('get_brief',{project_id:start.project_id},''),/Project scope denied/);
    await db.query('update superior_agent_tokens set project_ids=null,revoked_at=now() where id=$1',[tokenId]);
    await assert.rejects(call('start_session',repo,'start-test-1'),/Invalid agent token/);
    await db.exec('reset role;set role authenticated');
    await assert.rejects(db.query('select superior_agent_call($1,$2,$3::jsonb,$4,$5)',[tokenId,'get_brief','{}','','a'.repeat(64)]),/permission denied/);
  } finally {await db.close();}
});
