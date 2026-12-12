import { createFixture } from './database-fixture.mjs';
import { migrationPlan } from './migration-plan.mjs';
import { query } from './management.mjs';

const apply = process.argv.includes('--apply');
const dryRun = process.argv.includes('--dry-run');
if (apply === dryRun) throw new Error('Use exactly one of --apply or --dry-run.');
const plan = await migrationPlan();

if (dryRun) {
  const db = await createFixture();
  try {
    await db.exec(plan.sql.replace(/commit;$/, 'rollback;'));
    console.log(`PASS: ${plan.count} migrations executed and rolled back in embedded PostgreSQL. This is a local SQL dry-run, not hosted validation.`);
  } finally { await db.close(); }
} else {
  try {
    await query(plan.sql);
    console.log(`PASS: ${plan.count} Superior migrations applied or already current.`);
  } catch (error) {
    console.error('Migration transaction failed:', error.code ?? 'configuration/connection');
    process.exitCode = 1;
  }
}
