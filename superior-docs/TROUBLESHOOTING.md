# Troubleshooting

- **Owner page requests an authenticator code:** MFA is working. Complete it in the owner session. Automated tests do not disable factors or manufacture higher assurance.
- **Agent tools do not appear:** Run superior-doctor. Confirm the correct CODEX_HOME is attached, restart the host and inspect its MCP status. Existing running chats may not load new tools immediately.
- **Hooks are present but do not execute:** Configuration presence is not execution proof. Review exact definitions in Codex /hooks. Managed/cloud host policies can restrict local hooks; do not bypass those controls. The sentinel and Git heartbeat provide separate evidence paths.
- **Switching accounts loses Codex chat history:** Superior shares project briefs and handoffs, not provider-owned chat history. Keep SUPERIOR_HOME fixed; attach any additional CODEX_HOME. No Codex login files are copied.
- **Queue stays pending:** Check service origin, token expiry/scope, pause marker, ignore markers and network access. Use superior-hook flush. Dead-letter conflicts require review rather than blind retries.
- **No background heartbeat:** Check the Superior Sentinel scheduled task and profile sentinel.json timestamp. Registration and successful logon execution are separate checks. The task uses the current user's limited privileges.
- **A repository is missing:** Native starts and Git heartbeats discover visited repositories. The sentinel scans configured roots with bounds. Ancestor .superior-ignore markers suppress discovery. A repository-specific core.hooksPath can override the global path.
- **CI did not verify an item:** Check the exact repository, SHA, check name, successful signed delivery and unchanged item revision. Agent-reported test success is not signed CI proof.
- **A share returns 404:** It is invalid, expired, revoked or its source report was deleted. Reissue a new approved snapshot; revocation is not reversible.
- **AI drafting is unavailable:** Configure ANTHROPIC_API_KEY locally and in the deployment when desired. Live AI validation was intentionally skipped. Deterministic report generation remains available.
- **Restore fails:** Use a complete supported export, stop running timers, and inspect the safe validation error. No partial restore is committed. Existing unique identities or invalid dependencies can reject an import.
- **Supabase connection timeouts:** Read-only requests retry once; writes require their explicit idempotency contract. Check connectivity and provider logs before retrying unrelated mutations.
