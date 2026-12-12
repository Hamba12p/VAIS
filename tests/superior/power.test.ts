import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createFixture,migrateFixture } from '../../scripts/superior/database-fixture.mjs';
import { financeTotals,elapsedHours,calendarIcs,backupTables,projectTemplates } from '../../lib/superior/power';
test('finance preserves currencies and time/calendar output is deterministic',()=>{
  const rows=[{kind:'invoice',amount:1000,currency:'UGX'},{kind:'payment',amount:400,currency:'UGX'},{kind:'expense',amount:100,currency:'UGX'},{kind:'invoice',amount:10.25,currency:'USD'}];
  const ugx=financeTotals(rows).find(r=>r.currency==='UGX')!;assert.equal(ugx.outstanding,600);assert.equal(ugx.cashNet,300);assert.equal(ugx.margin,90);assert.equal(financeTotals(rows).find(r=>r.currency==='USD')!.billed,10.25);
  assert.equal(elapsedHours([{started_at:'2026-12-12T08:00:00Z',ended_at:'2026-12-12T09:30:00Z'}]),1.5);
  const ics=calendarIcs([{id:'fixture',title:'Line\nATTENDEE:injection, test; '+ 'é'.repeat(100),date:'2026-12-20'}],new Date('2026-12-12T00:00:00Z'));
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20261220'));assert.ok(!ics.includes('\r\nATTENDEE:'));assert.ok(ics.split('\r\n').every(line=>Buffer.byteLength(line)<=75));assert.equal(Object.keys(projectTemplates).length,3);
});
test('dependencies reject cycles, payment links enforce currency, and timers cannot overlap',async()=>{
  const db=await createFixture();try {
    await migrateFixture(db);const projects=(await db.query<{id:string}>("insert into superior_projects(name) values('A'),('B'),('C') returning id")).rows;
    await db.query('insert into superior_dependencies(project_id,depends_on) values($1,$2),($2,$3)',projects.map(p=>p.id));await assert.rejects(db.query('insert into superior_dependencies(project_id,depends_on) values($1,$2)',[projects[2].id,projects[0].id]),/cycle/);
    const invoice=(await db.query<{id:string}>("insert into superior_finance(project_id,kind,description,amount,currency) values($1,'invoice','Bill',100,'UGX') returning id",[projects[0].id])).rows[0].id;
    await assert.rejects(db.query("insert into superior_finance(project_id,kind,description,amount,currency,invoice_id) values($1,'payment','Payment',10,'USD',$2)",[projects[0].id,invoice]),/currency/);
    await db.query("insert into superior_time_entries(project_id,description) values($1,'Running')",[projects[0].id]);await assert.rejects(db.query("insert into superior_time_entries(project_id,description) values($1,'Another')",[projects[1].id]),/unique/);
    assert.equal(Number((await db.query<{billed:number}>('select billed from superior_finance_totals($1)',[projects[0].id])).rows[0].billed),100);
  }finally{await db.close();}
});
test('full workspace export restores into a fresh database and invalid imports roll back atomically',async()=>{
  const owner=randomUUID();const source=await createFixture();let backup:Record<string,any>;let project:string;
  const setup=async(db:Awaited<ReturnType<typeof createFixture>>)=>{await migrateFixture(db);await db.query('insert into auth.users values($1)',[owner]);await db.query('insert into superior_private.settings values(true,$1)',[owner]);await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:owner,role:'authenticated',aal:'aal1'})]);await db.exec('set role authenticated');};
  try {
    await setup(source);project=(await source.query<{id:string}>("insert into superior_projects(name) values('Portable project') returning id")).rows[0].id;
    await source.query("insert into superior_items(project_id,title,kind) values($1,'Portable task','task')",[project]);
    const invoice=(await source.query<{id:string}>("insert into superior_finance(project_id,kind,description,amount) values($1,'invoice','Portable invoice',500) returning id",[project])).rows[0].id;
    await source.query("insert into superior_finance(project_id,kind,description,amount,invoice_id) values($1,'payment','Portable payment',100,$2)",[project,invoice]);
    backup=(await source.query<{value:Record<string,any>}>('select superior_export_workspace() value')).rows[0].value;assert.deepEqual(Object.keys(backup.tables).sort(),[...backupTables].sort());assert.ok(!('superior_agent_tokens' in backup.tables));
  }finally{await source.close();}
  const target=await createFixture();try {
    await setup(target);const result=await target.query<{value:{rows:number}}>('select superior_restore_workspace($1::jsonb) value',[JSON.stringify(backup!)]);assert.ok(result.rows[0].value.rows>3);
    assert.equal((await target.query<{name:string}>('select name from superior_projects where id=$1',[project!])).rows[0].name,'Portable project');assert.equal((await target.query('select * from superior_items')).rows.length,1);assert.equal((await target.query('select * from superior_finance')).rows.length,2);
    const broken=structuredClone(backup!);broken.tables.superior_projects[0].name='Must roll back';broken.tables.superior_finance[0].amount=-1;
    await assert.rejects(target.query('select superior_restore_workspace($1::jsonb)',[JSON.stringify(broken)]),/check constraint/);
    assert.equal((await target.query<{name:string}>('select name from superior_projects where id=$1',[project!])).rows[0].name,'Portable project');
    await target.exec('reset role');await target.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:randomUUID(),role:'authenticated',aal:'aal1'})]);await target.exec('set role authenticated');await assert.rejects(target.query('select superior_restore_workspace($1::jsonb)',[JSON.stringify(backup!)]),/Owner required/);
  }finally{await target.close();}
});
