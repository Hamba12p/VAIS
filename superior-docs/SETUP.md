# Superior setup

Requires Node 20.9 or later and npm. Development validation on this workstation uses Node 24.13.0. Commands work in PowerShell.

1. Run `npm ci`.
2. Configure `.env.local` using ENV.md. The supplied Supabase public URL and publishable key are already configured locally. Keep this file untracked.
3. Run `npm run superior:owner` in PowerShell to enter an owner email and a hidden password. It requires the service role key, creates an owner only when Auth has no users, and writes only `OWNER_UID` to `.env.local`. It never saves the password. Alternatively create the owner through Supabase Auth administration and set `OWNER_UID` to that user's UUID. Configure `SUPABASE_DB_URL` with the database connection string supplied by Supabase. Never paste credentials into chat or commit them.
4. Configure `SUPABASE_ACCESS_TOKEN` for the target Supabase project, then run `npm run superior:configure-auth` to disable public signups and verify TOTP availability. The Management API token also replaces `SUPABASE_DB_URL` for migration and owner seeding. Local settings in `supabase/config.toml` do not configure the hosted project.
5. Run `npm run superior:migrate:dry-run`. This is an embedded PostgreSQL transaction and rollback, not a hosted change.
6. Run `npm run superior:migrate` to apply the reviewed Superior migration to the configured database, then `npm run superior:seed` to bind its owner. The seed does not create sample projects or credentials.
7. Run `npm run superior:verify-live` to inspect anonymous denial, hosted signup configuration, RLS flags and owner binding.
   Run `npm run superior:verify-auth` for live owner CRUD, disposable second-user isolation, password auth, TOTP and refresh checks. This creates and then deletes a clearly named test project and a disposable Auth identity. It uses an admin-generated, non-emailed owner test session and never reads or changes the owner's password or MFA factors.
8. Run `npm run superior:check` for typechecking, lint, local tests, migration dry-run, build and bundle budget.
9. Run `npm run dev`, visit `/superior/login`, and sign in with the configured owner. Enable an authenticator from account security if desired.

The migration runner tracks its own checksummed ledger in `superior_migrations.applied`. Use this runner consistently; do not also apply the same files using `supabase db push`. Migrations execute in one transaction and preserve existing unrelated tables. Owner changes require a deliberate migration.

For browser checks, install Chromium with `npx playwright install chromium`, then run `npm run superior:test:browser`. You can reuse an installed Chromium executable via `SUPERIOR_TEST_BROWSER`. These tests override the owner ID only in their disposable test server, make no authenticated mutations, and do not replace a real-owner authentication test.

For agent setup, run `npm install --global ./tools/superior-agent`, then `npm run superior:init -- --url https://vais-six.vercel.app`. Run `superior-doctor` and review the exact Codex hooks using `/hooks`. Restart IDE agent hosts to inherit user environment variables and load MCP configuration. See tools/superior-agent/README.md for multiple-account homes and pause/recovery commands. Node 20.19 or later is required for development checks.

Set SUPERIOR_TEST_LIVE=1 for the live browser/API suite. It creates and removes explicit fixtures. The owner UI case is skipped when the actual owner has MFA enabled; complete interactive acceptance without disabling MFA. Public share/calendar and agent-gateway tests remain runnable. AI provider validation is optional and was skipped at the user's request.
