# Completion plan

Updated 2026-12-12 after the user's request to reduce repeated work.

## Shared contract

Superior identity is the repository fingerprint and owner-bound agent credential, never the Codex account. Shared context lives in Supabase. Local delivery state lives in one Windows user profile outside CODEX_HOME. Switching a Codex login must not fragment project records. Separate CODEX_HOME directories require the same integration definitions while retaining independent authentication files.

## Remaining work

1. Close phase 9: repair the restore round-trip failure, verify rollback, validate calendar access and PWA assets, then run the complete phase gate once with a persistent result log.
2. Complete the account-independent harness: preserve host configuration, use shared Superior state and scoped tokens, install it for the current host, and test two isolated Codex configuration homes against one repository. Never copy account credentials or bypass host trust controls.
3. Launch: finish dependency/security review, deploy to the existing Vercel project, install the global package and logon task, test native Codex/Copilot session capture, cross-agent handoffs, offline replay and killed-session recovery, and finish operational documentation.

## Evidence strategy

Test each shared boundary once: owner/MFA/RLS, bearer scopes, repository identity, queue replay, immutable sharing and restore transactionality. Add focused tests for the remaining risks; do not rerun unchanged browser suites after every documentation edit. Run one final full gate after implementation stabilises. Preserve test logs so incoming user messages do not lose completion evidence.

## Current acceptance limits

- The owner has MFA enabled. Do not weaken it for unattended UI tests.
- Live Anthropic calls are skipped at the user's request.
- Vercel authentication is confirmed.
- Codex hook trust and host reload behaviour are host-controlled. Config presence alone is not execution proof.
- Changing accounts is a configuration-invariance test unless two actual account sessions are exercised; report that distinction.
