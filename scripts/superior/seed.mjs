import { ownerUid } from './env.mjs';
import { query, sqlLiteral } from './management.mjs';

const owner = sqlLiteral(ownerUid());
try {
  await query(`begin; lock table superior_private.settings in exclusive mode;
    do $seed$ begin
      if exists(select 1 from superior_private.settings where owner_uid <> ${owner}::uuid) then raise exception 'Owner rotation requires an explicit migration'; end if;
      if not exists(select 1 from auth.users where id=${owner}::uuid) then raise exception 'Create the owner in Supabase Auth before seeding'; end if;
      insert into superior_private.settings(singleton,owner_uid) values(true,${owner}::uuid) on conflict do nothing;
    end $seed$; commit;`);
  console.log('PASS: owner bound to Superior. No sample data inserted.');
} catch (error) {
  console.error('Owner seed failed:', error.code ?? 'owner validation or connection');
  process.exitCode = 1;
}
