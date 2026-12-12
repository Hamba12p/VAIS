import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { migrationFiles } from './database-fixture.mjs';
import { sqlLiteral } from './sql.mjs';
export async function migrationPlan() {
  const files = await migrationFiles();
  if (!files.length) throw new Error('No Superior migrations found.');
  let sql = `begin; select pg_advisory_xact_lock(hashtext('superior_migrations'));
    create schema if not exists superior_migrations;
    revoke all on schema superior_migrations from public, anon, authenticated;
    create table if not exists superior_migrations.applied (name text primary key, sha256 text not null, applied_at timestamptz not null default now());`;
  for (const file of files) {
    const source = await readFile(`supabase/migrations/${file}`, 'utf8');
    const hash = createHash('sha256').update(source).digest('hex');
    sql += `do $superior_apply$ begin
        if exists(select 1 from superior_migrations.applied where name=${sqlLiteral(file)} and sha256<>${sqlLiteral(hash)}) then raise exception 'Applied migration checksum mismatch'; end if;
        if not exists(select 1 from superior_migrations.applied where name=${sqlLiteral(file)}) then
          execute ${sqlLiteral(source)};
          insert into superior_migrations.applied(name,sha256) values(${sqlLiteral(file)},${sqlLiteral(hash)});
        end if;
      end $superior_apply$;`;
  }
  return { sql: `${sql} notify pgrst, 'reload schema'; commit;`, count: files.length };
}
