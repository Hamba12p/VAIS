import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFixture,migrateFixture } from '../../scripts/superior/database-fixture.mjs';
import { reportBody,messageBody,reportKinds,messageTemplates,type Evidence } from '../../lib/superior/report-content';
import { draftWithAnthropic } from '../../lib/superior/anthropic';
const evidence:Evidence={project:{id:'11111111-1111-4111-8111-111111111111',name:'Fixture',description:'Recorded scope',status:'active',due_on:null},items:[{id:'22222222-2222-4222-8222-222222222222',title:'Reported complete',description:'',kind:'task',status:'done',verification_status:'claimed_done'}],events:[{id:'33333333-3333-4333-8333-333333333333',summary:'Activity recorded',actor:'codex',provenance:'agent_reported',created_at:'2026-12-12T00:00:00Z'}],period:'2026-12-05 to 2026-12-12',truncated:false};
test('all report and message types keep completion claims explicitly unverified',()=>{
  for(const kind of reportKinds){const body=reportBody(kind,evidence);assert.match(body,/Reported complete \[UNVERIFIED\]/);assert.ok(body.includes('Activity recorded'));assert.ok(!body.includes('\u2014'));}
  for(const kind of messageTemplates){const body=messageBody(kind,evidence,'Test contact');assert.ok(body.startsWith('Dear Test contact,'));assert.match(body,/UNVERIFIED/);}
});
test('AI adapter uses bounded evidence without tools and rejects incomplete or credential-like output',async()=>{
  let sent:Record<string,any>={};const transport:typeof fetch=async(_url,init)=>{sent=JSON.parse(String(init?.body));return Response.json({stop_reason:'end_turn',content:[{type:'thinking',thinking:'Not collected'},{type:'text',text:'A draft with unverified claims.'}]});};
  assert.equal(await draftWithAnthropic(evidence,'client_weekly',{key:'fixture',transport}),'A draft with unverified claims.');assert.equal(sent.tools,undefined);assert.equal(sent.max_tokens,2500);assert.match(sent.system,/untrusted evidence/);
  await assert.rejects(draftWithAnthropic(evidence,'client_weekly',{key:'fixture',transport:async()=>Response.json({stop_reason:'max_tokens',content:[]})}),/incomplete/);
  await assert.rejects(draftWithAnthropic(evidence,'client_weekly',{key:'fixture',transport:async()=>Response.json({stop_reason:'end_turn',content:[{type:'text',text:'sk-proj-'+'x'.repeat(32)}]})}),/Credential/);
});
test('shares require approval, remain immutable across edits and expose no anonymous table access',async()=>{
  const db=await createFixture();
  try {
    await migrateFixture(db);const report=(await db.query<{id:string}>("insert into superior_reports(kind,title,body) values('client_weekly','Approved title','Original body') returning id")).rows[0].id;
    const share=()=>db.query<{id:string}>("insert into superior_report_shares(report_id,token_hash,title,body,kind,expires_at) values($1,$2,'ignored','ignored','ignored',now()+interval '7 days') returning id",[report,'a'.repeat(64)]);
    await assert.rejects(share(),/Approve/);await db.query('update superior_reports set approved_at=now() where id=$1',[report]);const id=(await share()).rows[0].id;
    await db.query("update superior_reports set body='Revised private body' where id=$1",[report]);
    const result=(await db.query<{body:string;title:string}>('select body,title from superior_report_shares where id=$1',[id])).rows[0];assert.equal(result.body,'Original body');assert.equal(result.title,'Approved title');
    assert.equal((await db.query<{approved_at:string|null}>('select approved_at from superior_reports where id=$1',[report])).rows[0].approved_at,null);
    await assert.rejects(db.query("update superior_report_shares set body='Changed' where id=$1",[id]),/immutable/);
    await db.query('update superior_report_shares set revoked_at=now() where id=$1',[id]);await assert.rejects(db.query('update superior_report_shares set revoked_at=null where id=$1',[id]),/reactivated/);
    await db.exec('set role anon');await assert.rejects(db.query('select * from superior_report_shares'),/permission denied/);
  }finally{await db.close();}
});
