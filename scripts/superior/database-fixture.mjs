import { PGlite } from '@electric-sql/pglite';
import { readFile, readdir } from 'node:fs/promises';

export async function migrationFiles() {
  return (await readdir('supabase/migrations')).filter(n => /^\d+_superior_.*\.sql$/.test(n)).sort();
}
export async function createFixture() {
  const db = new PGlite();
  // Auth contract fixture for local SQL tests. This does not run Supabase Auth.
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key);
    create table auth.mfa_factors (id uuid primary key, user_id uuid references auth.users(id), status text);
    create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
    create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
    create function auth.role() returns text language sql stable as $$ select auth.jwt()->>'role' $$;
    grant usage on schema public, auth to anon, authenticated, service_role;
    grant execute on all functions in schema auth to anon, authenticated, service_role;
  `);
  return db;
}
export async function migrateFixture(db) {
  for (const name of await migrationFiles()) await db.exec(await readFile(`supabase/migrations/${name}`, 'utf8'));
}
