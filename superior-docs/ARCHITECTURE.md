# Superior architecture

Superior is an isolated Next.js route group inside VAIS. Marketing URLs retain their own layout. Server components read data through a cookie-aware Supabase client. Every owner page, action and private API checks the configured owner and MFA assurance; PostgreSQL RLS independently enforces those boundaries.

The generic item model covers tasks, milestones, bugs, risks, decisions, ideas and scope-change proposals. Mutation triggers produce events and audit records. Health and reports derive from stored evidence. Completion claims remain separate from verified work. CI verification requires an owner binding to an unchanged item revision, repository, commit and check name plus a signed delivery receipt.

Agent traffic uses the stateless MCP or ingest/discovery endpoints with hashed, scoped, expiring bearer credentials. SQL rechecks token ownership, revocation and project scope in the mutation transaction. Writes carry idempotency keys and item updates require an expected revision. Returned records are untrusted data. Nothing in an ingested record can execute an action.

The workstation package maintains bounded facts, host-session mappings and a retry queue under SUPERIOR_HOME. This location is independent of Codex login and CODEX_HOME. Repository fingerprints unify clones/worktrees with the same root commit and normalised remote. Codex and Copilot consume the same project brief and handoffs. Account credentials, prompts, transcripts and private reasoning are never read or uploaded by Superior.

Native hooks capture starts, tool liveness, explicit validation exits and turn snapshots. SessionEnd only queues a local record. The sentinel flushes retries, discovers configured roots and recovers idle sessions with inferred provenance. Git hooks chain existing hooks. Signed GitHub events and nightly reconciliation form independent safety nets.

Reports are editable until approved. Sharing creates an immutable snapshot behind a hashed random token, expiry and revocation. Calendar subscriptions use separate revocable tokens. The PWA does not cache private data. Portable workspace exports use a single database snapshot; restore is an owner-only transaction that merges by ID and rolls back on invalid data. Credentials and bearer links are not portable backup data.
