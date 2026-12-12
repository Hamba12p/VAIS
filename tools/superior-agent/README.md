# Superior workstation agent

Requires Node 20.9 or later and Git. Windows is the primary supported installation target.

From the VAIS repository:

```powershell
npm install --global ./tools/superior-agent
npm run superior:init -- --url https://YOUR-APPLICATION-ORIGIN --root D:\PROBOOK
superior-doctor
```

Use the actual deployed origin. The setup command loads local environment configuration through the repository wrapper. It can provision scoped tokens using the local Supabase service credential and OWNER_UID, or reuse SUPERIOR_TOKEN_CODEX and SUPERIOR_TOKEN_COPILOT. It never prints tokens. Only scoped agent tokens are persisted to Windows user environment variables. Restart agent hosts afterwards to inherit them.

The installer preserves unrelated configuration and backs up changed MCP/instruction files under the private Superior profile. Codex MCP uses bearer_token_env_var. Copilot CLI uses its personal mcpServers configuration, while the workspace VS Code file uses servers. Review installed Codex hook definitions through `/hooks`; installer does not bypass host trust.

## Multiple Codex accounts

Superior does not use the Codex login as a project or session owner. All accounts for this Windows user share the same SUPERIOR_HOME, scoped token and repository fingerprint. Switching the login within one CODEX_HOME needs no Superior data migration. Authentication files and Codex conversation history remain under the host's control.

If your account manager switches CODEX_HOME, run `superior-codex --attach-only` once in that environment, or launch Codex through `superior-codex`. It attaches the integration to the selected home while retaining the shared Superior store. It never reads or copies auth.json. Set SUPERIOR_CODEX_BINARY to an executable path when the Codex launcher is not directly executable. Review new hook definitions through the host's /hooks control. Existing IDE sessions may require a host restart to load new MCP configuration; shared project briefs remain available from any newly connected session.

The logon task runs at limited privilege with a hidden window. Its sentinel flushes queued events, scans configured roots and recovers idle sessions. Git hooks preserve previous hooks, arguments, input and exit status. A Git heartbeat represents repository presence, not an agent session. A per-repository core.hooksPath can override the global path; native agent hooks remain independent.

```powershell
superior-hook pause
superior-hook resume
superior-hook flush
superior-sentinel --once
superior-doctor --offline
```

Place `.superior-ignore` in a repository or ancestor to suppress collection and delivery. Global pause prevents delivery, including already queued records. Profile data defaults to `%USERPROFILE%\.superior`, or SUPERIOR_HOME. Configured roots and idleMinutes can be adjusted in config.json. Inspect dead-letter entry error codes locally; never paste credentials into telemetry. SessionEnd only writes a local queue entry, so delivery requires a subsequent flush or running sentinel.

To remove the integration, pause it, stop and unregister the `Superior Sentinel` scheduled task, restore core.hooksPath from the profile's git-hooks.json, and remove only Superior's marked MCP/instruction blocks and hook handlers. Revoke the two scoped tokens in `/superior/tokens`, then remove their Windows user environment variables. Retain queued records until you have decided whether to deliver or discard them.
