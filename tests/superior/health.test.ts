import { test } from 'node:test';
import assert from 'node:assert/strict';
import { health,renewalBand,costTotals,type HealthInput } from '../../lib/superior/health';
import { publicAddress,checkUrl } from '../../lib/superior/uptime';
import { createFixture,migrateFixture } from '../../scripts/superior/database-fixture.mjs';
const day='2026-12-11';
const input:HealthInput={project:{due_on:'2026-12-08',budget:100,currency:'UGX',created_at:'2026-11-01T12:00:00Z'},items:[
  {kind:'milestone',status:'done',verification_status:'verified',weight:2,due_on:'2026-12-08',created_at:'2026-11-01T12:00:00Z',verified_at:'2026-12-10T12:00:00Z',probability:null,impact:null},
  {kind:'task',status:'active',verification_status:'open',weight:2,due_on:'2026-12-10',created_at:'2026-11-01T12:00:00Z',verified_at:null,probability:null,impact:null},
  {kind:'risk',status:'done',verification_status:'claimed_done',weight:1,due_on:null,created_at:'2026-11-01T12:00:00Z',verified_at:null,probability:5,impact:4},
],expenses:90,other_currency_expenses:1,awaiting_since:'2026-12-01T12:00:00Z',last_event:'2026-12-01T12:00:00Z'};
test('health matches hand-calculated penalties, weighted completion and forecast',()=>{
  const value=health(input,day);
  assert.equal(value.percent,50);
  assert.deepEqual(value.reasons.map(r=>r.penalty),[6,4,4,5,5,3]);
  assert.equal(value.score,73);assert.equal(value.velocity,0.5);assert.equal(value.forecast,'2027-01-08');
  assert.equal(value.burndown.at(-1)?.remaining,2);
  assert.equal(health({...input,items:[]},day).score,null);
});
test('renewal thresholds and currency totals preserve meaning',()=>{
  assert.equal(renewalBand('2027-01-10',day)?.label,'Due within 30 days');
  assert.equal(renewalBand('2026-12-25',day)?.label,'Due within 14 days');
  assert.equal(renewalBand('2026-12-14',day)?.label,'Due within 3 days');
  assert.equal(renewalBand('2026-12-10',day)?.severity,'urgent');
  assert.equal(renewalBand('2027-01-11',day),null);
  assert.deepEqual(costTotals([{monthly_cost:0.1,currency:'USD'},{monthly_cost:0.2,currency:'USD'},{monthly_cost:100,currency:'UGX'}]),[{currency:'USD',amount:0.3},{currency:'UGX',amount:100}]);
});
test('availability checks reject non-public networks and unsafe URLs',()=>{
  for(const value of ['127.0.0.1','10.0.0.1','169.254.169.254','192.168.0.1','100.64.0.1','::1','::ffff:127.0.0.1','fe80::1','fc00::1','2001:db8::1']) assert.equal(publicAddress(value),false,value);
  assert.equal(publicAddress('1.1.1.1'),true);assert.equal(publicAddress('2606:4700:4700::1111'),true);
  for(const value of ['http://example.com','https://user:password@example.com','https://example.com:8443','https://example.com?token=abc']) assert.throws(()=>checkUrl(value));
  assert.equal(checkUrl('https://example.com/health').pathname,'/health');
});
test('cron leases are service-only and suppress concurrent duplicate jobs',async()=>{
  const db=await createFixture();try {
    await migrateFixture(db);await db.exec('set role authenticated');
    await assert.rejects(db.query("select superior_claim_job('checks',300)"),/permission denied/);
    await db.exec('reset role;set role service_role');
    const a=await db.query<{token:string}>("select superior_claim_job('checks',300) as token");assert.ok(a.rows[0].token);
    const b=await db.query<{token:string|null}>("select superior_claim_job('checks',300) as token");assert.equal(b.rows[0].token,null);
    await db.query("select superior_finish_job('checks',$1,false)",[a.rows[0].token]);
    assert.ok((await db.query<{token:string}>("select superior_claim_job('checks',300) as token")).rows[0].token);
  } finally {await db.close();}
});
