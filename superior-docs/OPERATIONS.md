# Operations

## Daily checks

Run `superior-doctor` on the workstation. Review queue and dead-letter counts, gateway reachability, sentinel heartbeat and installed definitions. The review inbox shows completion claims and session debt. Weekly review brings together overdue work, risks, renewals, report drafts and running timers.

The daily Vercel cron runs at 03:00 UTC, 06:00 East Africa Time. It checks enabled public HTTPS assets, reconciles repository evidence and generates Friday report drafts. A secret bearer header and database leases protect it. No report is sent or approved automatically. Production scheduler execution is distinct from invoking the route in a test.

## Account and workspace switching

Superior's owner and scoped workstation credential are independent of Codex authentication. Keep one SUPERIOR_HOME across the user's Codex accounts. Switching login within one configuration home does not require migrating Superior data. For separate CODEX_HOME directories, run `superior-codex --attach-only` in each environment or use the wrapper to launch Codex. It changes integration definitions, not authentication files. Restart the IDE host when required to load new MCP configuration and review exact hook definitions through Codex /hooks.

## Queue recovery

`superior-hook pause` stops collection/delivery; `resume` enables it; `flush` attempts queued delivery. Inspect error codes locally in the profile. Retryable failures use exponential backoff. Invalid or conflicting payloads move to dead-letter. Do not copy secrets into logs or manually change idempotency keys to force a conflicting write through. An offline end event is delivered by the sentinel later. Idle recovery is inferred and does not verify work.

## Token rotation

Create a replacement token in `/superior/tokens`, update the matching Windows user environment variable locally, restart agent hosts, and verify gateway access. Revoke the old token after the replacement is verified. Never paste either token into chat. The installer provisions 90-day credentials. Calendar links and report snapshots have their own revocation controls.

## Backups and rollback

Download workspace JSON from Workspace tools before a restore or major data change. Restore merges by ID, preserves unrelated records and does not overwrite existing audit records. Stop running timers before restoration. Import validation errors roll the entire transaction back. Authentication, agent credentials, calendar credentials, report-share links and private caches are excluded. Portable limits are 10 MB and 50,000 rows per table; larger installations need an administrator PostgreSQL backup.

To roll back application code, use the previous verified Vercel deployment. Before this delivery the production deployment was `vais-jccn5sob9-12p.vercel.app`. Migrations are additive and checksummed; do not edit applied files. Create a forward repair migration rather than dropping live tables. Preserve database backups separately.

To uninstall local integration, pause it, stop and unregister the Superior Sentinel scheduled task, restore the previous core.hooksPath from the profile's git-hooks.json, and remove Superior's marked configuration/instruction blocks and hook handlers. Revoke scoped tokens, then remove their Windows user environment variables. Configuration backups are under the private profile's backups directory. Never delete Codex authentication files as part of uninstalling Superior.
