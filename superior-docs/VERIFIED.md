# Verified external behaviour

Checked 2026-12-11. Documentation evidence is distinct from runtime evidence.

| Topic | Official source | Finding and implementation |
| --- | --- | --- |
| Supabase changes | https://supabase.com/changelog.md | Reviewed relevant auth, client and CLI entries before implementation. |
| Supabase SSR | https://supabase.com/docs/guides/auth/server-side/creating-a-client | Browser and request-scoped server clients use cookie adapters. Refresh requires an auth call. Preserve cookie writes and prevent shared caching. Installed SSR types expose cache headers as a second setAll argument. |
| Next.js proxy | https://nextjs.org/docs/app/api-reference/file-conventions/proxy | Next.js 16 uses proxy.ts in place of middleware.ts. Confirmed installed Next.js 16.2.12 locally. |
| MFA | https://supabase.com/docs/guides/auth/auth-mfa/totp | Enrolment is followed by challenge and verification. Enforce assurance in application access checks and database policies. |
| RLS | https://supabase.com/docs/guides/database/postgres/row-level-security | Table grants and row policies are separate. Deny anonymous grants and use owner USING and WITH CHECK policies. |
| CLI | Locally executed supabase --help, supabase init --help, supabase migration new --help | Installed CLI successfully created config.toml and generated the migration filename. The changelog described a newer default config format; observed installed behaviour takes precedence. |
| Management SQL | https://supabase.com/docs/reference/api/v1-run-a-query | POST /v1/projects/{ref}/database/query accepts query, parameters and read_only. The runner sends the complete checksummed migration transaction in one request. The endpoint is documented as experimental. |
| Hosted Auth configuration | https://supabase.com/docs/reference/api/v1-update-auth-service-config | PATCH /v1/projects/{ref}/config/auth can disable public signups. Read-back and public Auth settings confirmed the applied setting. |
| Vercel cron | https://vercel.com/docs/schedules/cron-jobs/manage-cron-jobs | Legacy cron remains supported through vercel.json. CRON_SECRET is sent in the Authorization header. Delivery can repeat, so the implementation uses database leases and duplicate protection. Production execution remains a deployment acceptance check. |

| MCP current transport | https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http | Modern requests carry per-request metadata and matching protocol/method/name headers. The endpoint validates Origin and returns JSON; it does not advertise a streaming subscription capability. |
| MCP discovery | https://modelcontextprotocol.io/specification/2026-07-28/server/discover | Modern server discovery returns supported versions, capabilities, server identity and instructions. Results include resultType. |
| MCP compatibility | https://modelcontextprotocol.io/specification/2025-11-25/basic/transports | Legacy initialize remains supported for 2025-03-26, 2025-06-18 and 2025-11-25 clients. Standalone GET/DELETE streams are not provided. |

Checked 2026-12-12 for phase 5:

| Topic | Official source | Finding and implementation |
| --- | --- | --- |
| Codex hooks | https://learn.chatgpt.com/docs/hooks | Codex 0.159.3 is installed. User hooks live in CODEX_HOME/hooks.json. SessionStart injects hookSpecificOutput.additionalContext. Stop is per turn; SessionEnd is session closure, with a maximum three-second hook timeout. Hook definitions require review through /hooks. The installer preserves other handlers and does not bypass trust. |
| Copilot hooks | https://docs.github.com/en/copilot/reference/hooks-reference | Copilot 1.0.98 is installed. Personal hooks use COPILOT_HOME/hooks or the user .copilot/hooks directory, version 1, camelcase events. Direct exec and args avoid shell dependencies. SessionEnd has a shared 1.5-second shutdown budget, so it only queues a local record. Tool result success is not proof of command exit zero. |
| Copilot configuration | https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/use-hooks | User-level hook files cover all repositories. Existing hooks are retained. SessionStart additionalContext is supported; userPromptSubmitted output is not used for injection. |
| VS Code hooks | https://code.visualstudio.com/docs/agent-customization/hooks | Installed VS Code 1.150.0. Current Copilot harness shares CLI hooks. Legacy Local harness uses different configuration and is deprecated. The active user harness has not been inspected. |

Configuration-file tests are distinct from actual Codex/Copilot host execution. Native session acceptance remains part of phase 10.

Checked 2026-12-12 for phase 6:

| Topic | Official source | Finding and implementation |
| --- | --- | --- |
| Git chaining | https://git-scm.com/docs/git-hook | Installed Git 2.49 supports hook run, ignore-missing and to-stdin. The wrapper passes original arguments, standard streams and exit status, and retains the previous global path or repository hook directory. Pre-push stdin and exit 7 were tested. |
| Codex MCP | https://learn.chatgpt.com/docs/extend/mcp?surface=cli | Streamable HTTP configuration supports url and bearer_token_env_var in config.toml. Installer changes only its marked block. |
| Copilot MCP | https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-mcp-servers | CLI uses personal mcp-config.json with mcpServers and supports environment substitutions. It does not read VS Code's servers key. Installer writes separate configurations without literal tokens. |
| VS Code tasks | https://code.visualstudio.com/docs/debugtest/tasks | User tasks support process/shell types; folderOpen depends on workspace trust and automatic-task settings. Git heartbeat plus bounded root scanning is the dependable fallback; installer does not change task trust settings. |
| Windows tasks | https://learn.microsoft.com/en-us/powershell/module/scheduledtasks/register-scheduledtask | A current-user interactive limited-privilege logon task launches hidden PowerShell and Node. Registration requires OS permission; actual logon execution remains an installation acceptance check. |
| Webhook signatures | https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries | HMAC SHA-256 covers exact request bytes and is compared in constant time before parsing. Delivery IDs are transactionally deduplicated. |
| JSONC editing | https://github.com/microsoft/node-jsonc-parser | jsonc-parser 3.3.1 is the local package's only dependency. Targeted edits preserve comments and unrelated properties. |

Checked 2026-12-12 for phase 8: https://platform.claude.com/docs/en/api/messages/create documents POST /v1/messages, API version 2026-10-21 and Authorization bearer credentials. https://platform.claude.com/docs/en/models/overview lists claude-sonnet-5-5; it is the configurable default. The adapter limits input evidence and output tokens, provides no tools, accepts only completed text and rejects credential-like output. The user explicitly skipped live Anthropic validation. Adapter tests use injected test responses and are not provider proof.
