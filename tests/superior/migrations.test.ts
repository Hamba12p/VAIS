import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFixture } from '../../scripts/superior/database-fixture.mjs';
import { migrationPlan } from '../../scripts/superior/migration-plan.mjs';

test('migration runner is idempotent and refuses checksum drift', async () => {
  const db = await createFixture();
  try {
    const plan = await migrationPlan();
    await db.exec(plan.sql);
    await db.exec(plan.sql);
    assert.equal((await db.query('select * from superior_migrations.applied')).rows.length, plan.count);
    await db.exec("update superior_migrations.applied set sha256='changed'");
    await assert.rejects(db.exec(plan.sql), /checksum mismatch/);
  } finally { await db.close(); }
});
