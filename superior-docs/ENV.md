# Environment configuration

| Variable | Location | Purpose |
| --- | --- | --- |
| NEXT_PUBLIC_SUPABASE_URL | Application | Supabase project URL, public. |
| NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | Application | Publishable browser key, public. Replaces legacy NEXT_PUBLIC_SUPABASE_ANON_KEY. |
| OWNER_UID | Server and setup scripts | UUID of the only permitted owner. Missing configuration denies access. |
| SUPABASE_DB_URL | Migration workstation or trusted CI | Postgres connection string. Never exposed to browser code. |
| SUPABASE_ACCESS_TOKEN | Migration workstation or trusted CI | Supabase Management API access to the target project. Alternative to a direct database connection for migrations and required for automated hosted Auth configuration. Never deploy it to the browser. |
| SUPABASE_SERVICE_ROLE_KEY | Server | Privileged ingestion, share/calendar resolution and scheduled jobs. Never exposed to browser code. |
| SUPERIOR_URL | Server and agent workstation | Canonical application origin. |
| SUPERIOR_TOKEN_CODEX | Codex workstation | Scoped agent token shared across this user's Codex logins. |
| SUPERIOR_TOKEN_COPILOT | Copilot workstation | Scoped agent token for the shared project gateway. |
| SUPERIOR_HOME | Workstation | Shared delivery state, default user .superior directory, independent of CODEX_HOME. |
| SUPERIOR_CODEX_BINARY | Workstation, optional | Explicit executable for the account-independent launcher. |
| ANTHROPIC_API_KEY | Server, optional | AI drafting. Live validation was skipped at the user's request. |
| ANTHROPIC_MODEL | Server, optional | Defaults to claude-sonnet-5-5. |
| CRON_SECRET | Server and scheduler | Daily checks, reconciliation and Friday drafts. |
| GITHUB_WEBHOOK_SECRET | Server and GitHub webhook settings | Exact-byte webhook signature verification. |

Deploy only the runtime allowlist. SUPABASE_ACCESS_TOKEN, SUPABASE_DB_URL and personal GitHub credentials stay on the migration workstation. Agent tokens stay on the workstation, not in browser bundles. Runtime sign-in uses the owner's password directly through Supabase Auth and does not store it in project data. NEXT_PUBLIC_SUPABASE_ANON_KEY is the legacy alternative name; this project uses NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.
