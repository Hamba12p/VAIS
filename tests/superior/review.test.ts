import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createFixture,migrateFixture } from '../../scripts/superior/database-fixture.mjs';
test('review merges drafts without data loss, honours rules and denies second users',async()=>{
  const db=await createFixture();const owner=randomUUID();const stranger=randomUUID();
  try {
    await migrateFixture(db);await db.query('insert into auth.users values($1),($2)',[owner,stranger]);await db.query('insert into superior_private.settings values(true,$1)',[owner]);
    const projects=(await db.query<{id:string}>("insert into superior_projects(name) values('Draft'),('Target') returning id")).rows;
    const repo=(await db.query<{id:string}>("insert into superior_repos(project_id,fingerprint,remote) values($1,'review-fixture','github.com/example/repo') returning id",[projects[0].id])).rows[0].id;
    const item=(await db.query<{id:string}>("insert into superior_items(project_id,title,kind) values($1,'Keep this task','task') returning id",[projects[0].id])).rows[0].id;
    await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:stranger,role:'authenticated',aal:'aal1'})]);await db.exec('set role authenticated');
    await assert.rejects(db.query("select superior_review_repo($1,'merge',$2)",[repo,projects[1].id]),/Owner required/);
    await db.exec('reset role');await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:owner,role:'authenticated',aal:'aal1'})]);await db.exec('set role authenticated');
    await db.query("select superior_review_repo($1,'merge',$2)",[repo,projects[1].id]);
    assert.equal((await db.query<{project_id:string}>('select project_id from superior_items where id=$1',[item])).rows[0].project_id,projects[1].id);
    assert.equal((await db.query<{status:string}>('select status from superior_projects where id=$1',[projects[0].id])).rows[0].status,'archived');
    await db.exec("insert into superior_adoption_rules(github_owner) values('allowed-owner')");
    const next=(await db.query<{id:string}>("insert into superior_projects(name) values('Auto draft') returning id")).rows[0].id;
    await db.query("insert into superior_repos(project_id,fingerprint,remote) values($1,'auto-fixture','github.com/allowed-owner/repo')",[next]);
    assert.equal((await db.query<{status:string}>('select status from superior_projects where id=$1',[next])).rows[0].status,'active');
    await db.exec('reset role');await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:stranger,role:'authenticated',aal:'aal1'})]);await db.exec('set role authenticated');
    assert.equal((await db.query('select * from superior_adoption_rules')).rows.length,0);
  }finally{await db.close();}
});
test('CI verifies only owner-bound unchanged claims from a signed delivery receipt',async()=>{
  const db=await createFixture();
  try {
    await migrateFixture(db);const project=(await db.query<{id:string}>("insert into superior_projects(name) values('CI fixture') returning id")).rows[0].id;
    const repo=(await db.query<{id:string}>("insert into superior_repos(project_id,fingerprint,remote) values($1,'ci-fixture','github.com/owner/repo') returning id",[project])).rows[0].id;
    const items=(await db.query<{id:string;updated_at:string}>("insert into superior_items(project_id,title,kind,status,verification_status) values($1,'Current claim','task','done','claimed_done'),($1,'Edited claim','task','done','claimed_done') returning id,updated_at",[project])).rows;
    for(const item of items)await db.query('insert into superior_ci_links(item_id,repo_id,head_sha,check_name,item_updated_at) values($1,$2,$3,$4,$5)',[item.id,repo,'a'.repeat(40),'build',item.updated_at]);
    await db.query("update superior_items set updated_at=updated_at+interval '1 second' where id=$1",[items[1].id]);
    const data={head:'a'.repeat(40),name:'build',status:'completed',conclusion:'success',remote:'github.com/owner/repo'};
    await db.query("insert into superior_events(project_id,actor,provenance,kind,summary,data) values($1,'codex','hook_captured','github.workflow_run','Forged CI claim',$2::jsonb)",[project,JSON.stringify(data)]);
    assert.equal((await db.query("select id from superior_items where verification_status='verified'")).rows.length,0);
    await db.exec('set role service_role');
    await db.query("select superior_github_event($1,$2,'github.com/owner/repo','github.workflow_run','Signed CI success',$3::jsonb)",[randomUUID(),'a'.repeat(64),JSON.stringify(data)]);
    assert.deepEqual((await db.query<{id:string}>("select id from superior_items where verification_status='verified'")).rows.map(r=>r.id),[items[0].id]);
  }finally{await db.close();}
});
