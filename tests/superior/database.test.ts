import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFixture, migrateFixture } from '../../scripts/superior/database-fixture.mjs';

const owner = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';
test('PostgreSQL policies enforce owner, second-user, anonymous and MFA boundaries', async () => {
  const db = await createFixture();
  try {
    await migrateFixture(db);
    await db.exec(`insert into auth.users values ('${owner}'),('${other}'); insert into superior_private.settings values(true,'${owner}');`);
    const tables = await db.query<{ tablename: string; rowsecurity: boolean }>("select tablename,rowsecurity from pg_tables where schemaname='public' and tablename like 'superior_%'");
    assert.ok(tables.rows.length >= 17, 'Foundation and review tables must exist');
    assert.ok(tables.rows.every(t => t.rowsecurity));
    await db.exec(`set role authenticated; set request.jwt.claims='{"sub":"${owner}","role":"authenticated","aal":"aal1"}';`);
    await db.exec("insert into superior_projects(name) values('Owner project');");
    assert.equal((await db.query('select * from superior_projects')).rows.length, 1);
    assert.equal((await db.query("select * from superior_audit_log where entity='superior_projects'")).rows.length, 1);
    await assert.rejects(db.exec("delete from superior_audit_log"), /permission denied/);
    await db.exec(`set request.jwt.claims='{"sub":"${other}","role":"authenticated","aal":"aal2"}';`);
    for (const { tablename } of tables.rows) assert.equal((await db.query(`select * from ${tablename}`)).rows.length, 0, tablename);
    await assert.rejects(db.exec("insert into superior_projects(name) values('Intruder')"), /row-level security/);
    await db.exec("update superior_projects set name='Intruder'; delete from superior_projects;");
    await assert.rejects(db.exec("update superior_private.settings set owner_uid='22222222-2222-4222-8222-222222222222'"), /permission denied/);
    await db.exec('reset role; set role anon;');
    for (const { tablename } of tables.rows) await assert.rejects(db.query(`select * from ${tablename}`), /permission denied/);
    await db.exec(`reset role; insert into auth.mfa_factors values ('33333333-3333-4333-8333-333333333333','${owner}','verified'); set role authenticated; set request.jwt.claims='{"sub":"${owner}","role":"authenticated","aal":"aal1"}';`);
    assert.equal((await db.query('select * from superior_projects')).rows.length, 0);
    await assert.rejects(db.exec("insert into superior_projects(name) values('MFA bypass')"), /row-level security/);
    await db.exec(`set request.jwt.claims='{"sub":"${owner}","role":"authenticated","aal":"aal2"}';`);
    const rows = await db.query<{ name: string }>('select name from superior_projects');
    assert.equal(rows.rows[0].name, 'Owner project');
    await db.exec('reset role; delete from superior_private.settings; set role authenticated;');
    assert.equal((await db.query('select * from superior_projects')).rows.length, 0);
  } finally { await db.close(); }
});
