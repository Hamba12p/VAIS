# Superior context and setup review, 17 December 2026

## Delivered

The living Atlas and source-context pages are deployed at the existing VAIS production site. Atlas provides six working views: Landscape, Work, Risks, Activity, Functions and Context. Existing routes and owner/MFA/RLS boundaries remain in place. Source work candidates can be accepted into the backlog with repeat-safe item identity and a stale-snapshot check.

The local scan covered `D:\PROBOOK`, `D:\TRAINP-E`, `E:\` and `C:\Users\PROBOOK`, with six-directory depth and per-root directory limits. It found 84 checkout candidates: 79 readable checkouts, including 23 duplicate copies, and five unavailable candidates. All 56 distinct captured repository identities received confirmed server acceptance. No directory-count cap was hit; directories beyond the configured depth were not searched.

The hosted snapshot contained:

| Evidence | Count |
|---|---:|
| Project records | 82 |
| Projects with a source-context index | 56 |
| Indexed document excerpts | 191 |
| Package manifests | 61 |
| Route files | 315 |
| Source modules | 928 |
| Documented work candidates | 73 |
| Indices marked partial | 39 |
| Structured work items | 5 |
| Recorded open risks | 2 |
| Infrastructure assets | 95 |

Thirty-nine previously empty draft profiles were populated from their accepted source snapshots; VAIS's description was updated separately. Existing non-empty profiles were retained. Source inventory, operational capability and verified delivery remain distinct.

The 26 project records without a source index remain visible as coverage gaps. This scan does not establish that every historical project has a valid matching local checkout. Repository identity reconciliation remains an explicit review action; names and technology overlap are insufficient evidence for merging projects.

## Setup repairs

- Expanded persistent discovery roots and added a repeatable preview/apply context-sync command.
- Added cached discovery with rotation through batches of eight repositories, tested beyond one batch.
- Repaired queue starvation by separating delivery attempts from deferred and blocked entries, and giving unresolved orphan recovery lower priority.
- Required a matching server handoff receipt before queued session closure.
- Excluded private agent state and non-repository session ends. Historical excluded/unmatched records remain local and are not uploaded.
- Aligned client redaction with the stricter database credential guard. One guarded import was safely replaced and confirmed; database protections were retained.
- Restarted the scheduled sentinel and removed an older surviving sentinel process. The final live doctor check passed both agent gateways, fresh heartbeat, running scheduled task, context acceptance and actionable queue checks. A running process and fresh heartbeat are current runtime evidence, not proof of every future logon.

## Remaining evidence gaps

Four candidates have invalid or unavailable Git metadata: `D:\PROBOOK\classyv`, `D:\PROBOOK\solicited pros\backup`, the `WarRoom\bou60-repo-scaffold\bou60-repo` candidate, and the `uganda_interop_layer_docs\VAIS.worktrees\copilot-worktree-2026-07-04T16-38-12` candidate under `D:\PROBOOK\solicited pros`.

`E:\_c_relocated\snapshots\MoneyRain_20261116_023024` failed Git's ownership check. Its trust configuration was not changed. These five candidates were not imported as fabricated repositories.

The owner-authenticated Atlas and backlog-acceptance flow still requires an actual MFA session. Neither an admin-generated session nor isolated component rendering is claimed as that acceptance. The two risks and two follow-up tasks created in Superior record identity reconciliation, unavailable checkouts, candidate/relationship review and owner UI acceptance.

## Verification

- The consolidated local gate passed type checking, lint, 45 tests, all ten migration dry-runs, production build and bundle inspection. No schema migration was needed for context JSON.
- Subsequent focused regression checks passed, including nine context/client tests covering multi-batch discovery, plus credential-guard alignment. Final TypeScript checking passed after the added tests.
- Nine distinct browser checks passed across the existing workspace and new Atlas. Atlas was exercised at 320, 768 and 1440 px in light/dark themes, with enlarged text, reduced motion, keyboard selection and functional filters/views. Screenshots were visually inspected.
- Hosted anonymous data denial, disabled signup, owner binding and RLS flags passed. The deployed agent brief returns the context contract and both new routes redirect anonymous requests to owner sign-in.
- Production dependency audit reported zero vulnerabilities. This does not substitute for a full security audit.
- UI verdict: **Provisional**. No S0 or S1 defects were found in the exercised component flows. Actual owner MFA UI acceptance, screen-reader testing and field performance measurements were not covered.

Detailed command evidence remains in `.tmp/superior-*`; the private local sync report is `SUPERIOR_HOME/context-sync.json`. Completion is an implementation claim with the above evidence and limits, not an assertion that all source content or all projects are independently verified.
