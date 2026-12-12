# Superior decisions

## 2026-12-11: scope and phase gates

The user confirmed implementation of all ten phases. Each phase must pass its required checks before the next begins. Outstanding checks and credentials are recorded in STATUS.md; incomplete checks are not counted as passes.

## Existing framework

The application initially used Next.js 16.2.12 with React 19, rather than Next.js 14 in the brief. Retain Next.js 16 and use proxy.ts. Use asynchronous cookies and searchParams. Marketing pages moved under a route group without changing their public URLs. Only the marketing group imports marketing components and styles. Superior inherits the font definitions and Tailwind base but no marketing client components.

## Supabase integration

Use the supplied publishable key and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY instead of the legacy NEXT_PUBLIC_SUPABASE_ANON_KEY. Install exact package versions and update package-lock.json. The user already has Supabase skills available; do not duplicate optional skill installations.

The supplied middleware example instantiated a client but did not call an auth method. Superior calls getUser to refresh and verify the current identity. Each server action and protected page checks identity again. Private responses use no-store, including redirects and errors.

## Database isolation

Use public.superior_* names to avoid colliding with any existing tables in this Supabase project. They correspond to the domain table names in the brief. Do not add an unrelated todos demo or replace the marketing homepage.

PostgreSQL cannot read Next.js environment variables. The seed script binds OWNER_UID to a single private settings row, with no client write grants. It refuses implicit owner rotation. A private, fixed-search-path function compares auth.uid() against that row and enforces aal2 when the owner has a verified MFA factor. Public user metadata never participates in authorisation. All domain tables have RLS and explicit grants. Audit triggers store identifiers and action names, not field values.

## Local and hosted checks

Embedded PostgreSQL runs real migrations and RLS tests using a minimal auth schema fixture. It does not run the Supabase Auth service or establish hosted API isolation. Hosted checks are separate and require configured credentials. The dry-run executes SQL inside a transaction and rolls it back. The explicit apply command uses a private migration ledger, checksums and an advisory lock; do not mix this ledger with Supabase db push for the same files. Local Supabase configuration is also supplied for a full local stack when Docker is available.

The provided management token has access to the target project. Migration and seed scripts now support the Management API as an alternative to a database connection string. Each transaction is sent as one SQL request, preserving advisory locking and rollback. The original CLI login belongs to a different account and is not changed.

Live verification creates a disposable second Auth user, tests password sign-in and TOTP on that disposable identity, then removes it. Owner CRUD and refresh use a non-emailed admin-generated test session. Owner password sign-in through the UI is not claimed as tested, and the owner's password and existing MFA factors are never changed.

## Public signups

The local Supabase config disables signup. Hosted signup settings are separate. A local config edit does not change the hosted service. verify-live checks the actual hosted Auth setting.

## Phase boundary

Foundation screens display actual queried data or an explicit empty state. Later phase controls and mock dashboard statistics are not rendered before implementation.

## JavaScript budget amendment

The first build measured 147.19 KiB gzip of initial JS, including approximately 130 KiB of shared Next.js runtime. The owner explicitly instructed "ignore limit, expand horizon". Remove the 100 KiB failure threshold, continue reporting total sizes, and retain the check preventing marketing animation imports in Superior.

## Node 20 compatibility

The latest Supabase client required Node 22. Registry metadata identifies supabase-js 2.109.0 as the last stable release declaring Node 20 support and SSR 0.12.0 as the latest stable SSR release whose peer range accepts that version. Pin those exact compatible versions. The test script enumerates test files itself because Node 20 does not expand the newer test-runner glob syntax on Windows.

The client also requires an explicit WebSocket transport on Node 20. Server clients and administrative scripts use ws; browser clients retain the browser's native implementation. Node 20.20.2 tests verify this path.

## Existing dependency security

The initial dependency tree contained critical advisories in Next.js and cross-spawn. Next.js was updated within major 16 to 16.5.1, and cross-spawn was updated within its existing dependency range. npm reported zero remaining critical vulnerabilities after these changes. The remaining high/moderate dependency findings are tracked for launch hardening. See the vendor's Windows advisory: https://github.com/vercel/next.js/security/advisories/GHSA-p293-qw3h-jr36.

## Core events and views

Database triggers write project and item events in the same transaction as mutations. Failed writes cannot create a success event. Deleting a project retains its history with a null project foreign key and a stable entity ID in event data. The portfolio view uses security_invoker so it inherits source-table RLS. Completion rings represent weighted verified work; the separate health model belongs to Phase 3.

Credential-like markers are rejected at the server input boundary and by a database trigger on domain records. User content is rendered as text. Quick capture lists the 100 most recently updated non-archived projects; the paginated portfolio and per-project form remain available for older projects.

## Health and availability

Delivery scope includes tasks, milestones and bugs, using their explicit weights. Only verified work counts as completed. Health starts at 100 and subtracts capped penalties: project slip (2/day, max 25), unverified overdue items (4/item, max 20), unverified risks (probability times impact divided by 5, max 20), inactivity after seven days (1.5/day, max 15), recorded budget burn ahead of verified delivery plus a 15% allowance (difference times 20, max 15), and awaiting client replies after seven days (1/day, max 10). Each penalty is rounded separately. Empty delivery scope is not scored. Unrated risks use an explicitly labelled 3/5 assumption. Other-currency expenses are not converted or included in budget burn.

Velocity is verified weight over the last 28 days divided by four. Forecasts extrapolate remaining weight at that pace and are absent without verified history. Burndown describes the current item scope using creation and verification dates; it does not invent historical scope for deleted records. Automated check events do not reset human/agent activity staleness.

Availability checking is opt-in per asset. It performs HEAD requests to public HTTPS port 443, without credentials or query strings, validates every DNS result and redirect, pins each connection to a validated address and imposes DNS/network timeouts. Daily cron at 03:00 UTC processes the 24 least recently checked assets with concurrency six. Service-only database leases prevent concurrent duplicate jobs, and hourly unique check slots prevent duplicate records on retries. The schedule is a sampling mechanism, not continuous uptime monitoring. Test servers use a separate job namespace.

## Agent gateway

Support both modern MCP 2026-07-28 per-request metadata and the legacy initialize flow. Modern header/body mismatches are rejected before tool execution. Static scoped bearer credentials are the explicitly requested private authentication strategy; the server does not advertise OAuth or subscriptions. Product session IDs are explicit tool arguments, not transport sessions.

Agent tokens are bound to the configured owner, expire, and are stored only as SHA-256 hashes. A database function rechecks revocation, owner binding, tool permission and project scope in the mutation transaction. Database rate buckets cap valid-token requests at 120 per minute. Incoming JSON is limited to 64 KiB and ten seconds of body reading. Credential-like strings, null characters and excessive nesting are rejected.

Every write has a stable idempotency key. Results are cached with owner, actor, request hash and project binding; changing a request under the same key is a conflict. Item updates also require the previously observed updated_at value. Agent writes cannot set verified status. Draft project profiles may be populated automatically; profiles for active projects become proposals. Returned project records are explicitly labelled untrusted data, and are never executed as instructions.

Supabase read requests retry once on a transport failure, with a deadline on each attempt. Writes are not automatically replayed by this transport helper; agent retries use their explicit idempotency keys. Auth lookup memoization uses React's render/request-local cache, not a persistent application cache.

## Phase 5: bounded ambient capture

Hooks collect repository metadata and explicit command exit status, not prompts, transcripts or complete tool arguments. Unknown command status stays unknown. Real environment files are never read. Facts, including dependency names and README excerpts, are bounded and redacted on both sides. Detected infrastructure is labelled unverified and never enables availability checks automatically.

SessionEnd only appends a deterministic local queue entry. Network delivery, Git reads and recovery happen outside its shutdown budget. An automatic fallback cannot replace an explicit agent handoff. An unmatched end becomes passive repository discovery later, not a fabricated agent session. Global pause and ancestor .superior-ignore markers suppress delivery.

Database tests run with one test-file process at a time because concurrent embedded PostgreSQL engines exhausted this Windows host's memory. Assertions and coverage are unchanged. Global hook installation is deferred to superior-init so URL, scoped tokens and recovery tooling can be configured together. Codex hook trust remains an explicit host control.

## Phase 6: recovery and installation

The sentinel scans only configured roots, with directory and depth limits, skips symlinks and ignored repositories, and runs every 30 seconds. Discovery scans run every five minutes. Idle recovery defaults to 30 minutes without a captured agent heartbeat and is explicitly inferred. A Git heartbeat creates repository presence, not an agent identity. Native hooks update liveness without collecting tool arguments. Server reconciliation records observed Git revisions missing a work event; it never claims a build passed or that work is complete.

GitHub signatures bind exact bytes. The route retains a small allowlist of push, PR and CI fields, not full payloads. A remote must resolve to exactly one non-ignored project. Delivery identity conflicts fail closed. Webhook fixtures prove signature and persistence paths, not a real GitHub provider delivery.

superior-init provisions scoped 90-day tokens when local admin credentials are available, writes Windows user environment variables, preserves MCP configuration and instruction files, installs hooks and a limited-privilege logon task, and queues an installation session. Configuration backups remain in the private Superior profile. No prompts or approval policies are changed. VS Code folderOpen behaviour cannot guarantee global presence across trust settings, so Git heartbeats and bounded scanning are used. Native hooks and production installation remain separate from configuration-file validation.

## Phase 7: review and evidence

Repository merges accept only a single-repository draft source and an existing target. Domain rows and events move together in one owner-checked transaction; the source is archived. Tokens are not broadened to the target. Auto-adoption matches an explicitly configured remote-name rule, not verified GitHub ownership, and does not change authorisation.

CI verification requires an owner-created binding to the exact item revision, repository, commit SHA and workflow/check name. A successful signed GitHub delivery must have its private delivery receipt. Agent-authored events that imitate CI event names cannot verify an item. Edits invalidate the binding through revision mismatch. The live agents strip polls an owner-protected endpoint every 30 seconds while visible and reports refresh failure; it does not imply realtime transport.

## Phase 8: communications and sharing

Templates and reports are generated from bounded stored evidence. Completion claims remain explicitly unverified. AI drafting is optional, owner-triggered, limited to one attempt per minute, and supplies no tools. The user's decision to skip live Anthropic validation does not prevent deterministic report generation. Email and WhatsApp links open user-controlled drafts; no messages are sent automatically or marked sent by opening a link.

Reports require explicit approval before sharing. A new 256-bit bearer token resolves only to an immutable title/body/kind snapshot with an expiry of at most 30 days. Only its hash is stored. Report edits clear approval and do not change existing snapshots. Revocation cannot be undone. The public exception is limited to the exact high-entropy share path; all workspace data remains owner-protected. Documents render escaped text with simple heading/list formatting, never raw HTML. PDF export uses print CSS and the browser's save-as-PDF path.

Friday drafts are generated by the existing daily cron and await approval. Scope changes are idea items with structured proposed/approved/rejected fields. Approval does not silently alter budgets or deadlines.
