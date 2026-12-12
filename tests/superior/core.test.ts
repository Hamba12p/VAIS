import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFixture, migrateFixture } from '../../scripts/superior/database-fixture.mjs';
import { assertNoSecrets, redactSecrets } from '../../lib/superior/secrets';
import { completion, activityDays } from '../../lib/superior/presentation';
import { itemInput, projectInput } from '../../lib/superior/forms';

test('domain validation, credential rejection and derived activity are deterministic', () => {
  assert.equal(completion(3,4),75); assert.equal(completion(0,0),0);
  const days=activityDays([{day:'2026-12-11',total:2}],'2026-12-11');
  assert.equal(days.length,84); assert.deepEqual(days.at(-1),{day:'2026-12-11',total:2});
  assert.equal(days.reduce((n,d)=>n+d.total,0),2);
  const secret='sk-proj-'+ 'x'.repeat(32);
  assert.throws(()=>assertNoSecrets({description:secret}),/Credential/);
  assert.equal(redactSecrets(`key ${secret}`),'key [REDACTED]');
  assert.doesNotThrow(()=>assertNoSecrets('Store ANTHROPIC_API_KEY in the hosting environment.'));
  assert.equal(projectInput.parse({name:' Test ',description:'',status:'draft',due_on:'',budget:'',currency:'ugx'}).budget,null);
  assert.equal(itemInput.safeParse({project_id:'11111111-1111-4111-8111-111111111111',title:'Task',description:'',kind:'task',status:'active',starts_on:'2026-12-12',due_on:'2026-12-11',weight:1}).success,false);
});

test('mutations produce atomic events, views respect RLS and project deletion preserves history', async () => {
  const db=await createFixture();
  try {
    await migrateFixture(db);
    await db.exec(`insert into auth.users values('11111111-1111-4111-8111-111111111111'); insert into superior_private.settings values(true,'11111111-1111-4111-8111-111111111111'); set role authenticated; set request.jwt.claims='{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","aal":"aal1"}';`);
    const p=await db.query<{id:string}>("insert into superior_projects(name) values('Test project') returning id"); const id=p.rows[0].id;
    await db.query("insert into superior_items(project_id,title,kind,weight) values($1,'Task','task',4)",[id]);
    assert.equal((await db.query('select * from superior_events')).rows.length,2);
    await assert.rejects(db.query("insert into superior_items(project_id,title,kind,verification_status) values($1,'Invalid verified','task','verified')",[id]),/check constraint/);
    assert.equal((await db.query('select * from superior_events')).rows.length,2);
    await assert.rejects(db.query("insert into superior_projects(name) values($1)",['sk-proj-'+'x'.repeat(32)]),/Credential-like/);
    await assert.rejects(db.exec("insert into superior_events(actor,provenance,kind,summary) values('human','hook_captured','spoof','spoof')"),/permission denied/);
    await db.exec("update superior_items set verification_status='verified', verified_at=now(), verification_evidence='Owner approval',status='done'");
    const view=await db.query<{verified_weight:string;total_weight:string}>('select verified_weight,total_weight from superior_project_overview');
    assert.equal(Number(view.rows[0].verified_weight),4); assert.equal(Number(view.rows[0].total_weight),4);
    await db.exec(`set request.jwt.claims='{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated","aal":"aal2"}';`);
    assert.equal((await db.query('select * from superior_project_overview')).rows.length,0);
    await db.exec(`set request.jwt.claims='{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","aal":"aal1"}';`);
    await db.query('delete from superior_projects where id=$1',[id]);
    assert.equal((await db.query('select * from superior_items')).rows.length,0);
    const history=await db.query<{project_id:string|null}>('select project_id from superior_events');
    assert.equal(history.rows.length,5); assert.ok(history.rows.every(e=>e.project_id===null));
  } finally { await db.close(); }
});
