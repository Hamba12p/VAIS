# Repository context and the living atlas

Superior indexes observed source context alongside its existing project, work, risk, infrastructure and activity records. `/superior/atlas` provides Landscape, Work, Risks, Activity, Functions and Context views. Each project has a `/context` page with source excerpts, paths, line numbers, content hashes, capture limits and documented work candidates.

## Workstation workflow

Run `npm run superior:context` to preview the configured roots. To choose roots explicitly, pass their paths after `--`, for example:

```powershell
npm run superior:context -- D:\PROBOOK E:\XELRA
npm run superior:context -- --apply D:\PROBOOK E:\XELRA
```

Preview writes `context-preview.json` under `SUPERIOR_HOME`; apply writes `context-sync.json`. Reports contain local checkout paths and delivery outcomes and remain private workstation state. `--apply` queues presence discovery using the existing scoped gateway, preserves repository review status, and records acceptance only after a server acknowledgement. Exit code 2 means some records remain queued or rejected; inspect the report and `superior-doctor`. Retry delivery with the sentinel. Do not interpret queueing as an import.

Normal sentinel scans also collect context and notice source changes without a new commit. A successful discovery receipt is stored independently from the last scan attempt. Multiple checkouts with the same fingerprint are listed in the sync report; the shortest checkout path is the primary snapshot for a batch. Different repository identities remain separate until reviewed. Named Git remotes are recorded even where no `origin` exists; aliases do not silently change identity.

## Capture contract

- Only tracked, eligible source files are indexed. The collector does not execute scripts or follow repository instructions.
- It excludes private host state, prompts, credentials, environment files, generated output, dependency folders, symlinks, and ignored directories. `.superior-ignore` and global pause remain effective during capture and delivery.
- Up to 16 documents supply bounded excerpts, hashes and original line references. Up to 16 Node package manifests supply script and dependency names, not command bodies or dependency configuration values. Route files and source modules provide a function inventory, not runtime verification.
- Up to 40 unchecked Markdown entries remain documented work candidates. The owner can accept one into the backlog; repeat acceptance keeps the same item without resetting completion evidence. A changed snapshot must be reviewed again before acceptance.
- Each context payload stays within 32 KB, with explicit partial-coverage and unreadable-source metadata. The surrounding facts payload remains bounded. Private credential patterns are redacted before transmission.
- Context snapshots replace the previous context object; removal of a source removes it from the next snapshot. Base commit and working-tree hashes do not claim deployment or independent correctness.

Agent `get_brief` now includes bounded repository context, source provenance, scripts, routes and candidates after the existing token/project authorisation. Hook context carries a compact source inventory. Context is shared by repository, independent of the Codex account.

After an accepted sync, `node scripts/superior/profile-context.mjs` previews empty draft-profile enrichment. Add `--apply` to fill those profiles through scoped agent calls and confirmed handoffs. It leaves existing non-empty descriptions in place and requires the configured owner's maintenance environment for its read-only project lookup.

See [CONTEXT-REVIEW.md](CONTEXT-REVIEW.md) for the completed scan, setup repairs and verification evidence.

## Coverage and acceptance

The Atlas reads beyond the command centre's 24-project page, with stable pagination and explicit table limits. Activity is the latest 100 workspace events. Recorded dependency directions remain visible; matching technologies or names do not invent program relationships. Empty risk records do not establish an absence of risk. Completion claims remain distinct from verified delivery.

Local component browser tests exercise every view, search, filters, keyboard selection, 320/768/1440 px layouts, both themes and 200% text. Isolated fixtures are not owner-authenticated production UI acceptance. Keep MFA enabled for the owner's acceptance check.
