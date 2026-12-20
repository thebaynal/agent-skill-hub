# Security Policy

## Security Model

`skill-search` is designed to inspect and manage AI agent skills (`SKILL.md` bundles and helper scripts) locally with defense-in-depth protections:

1. **Pre-Install Static Trust Audit (`src/core/audit.ts`):**
   - Remote skills are statically scanned before installation across `SKILL.md`, `references/`, and `scripts/` for prompt injection, invisible Unicode bidi/zero-width characters, `curl | sh` pipes, destructive shell commands, credential/secret references, exfiltration endpoints, obfuscated payloads, and opaque binary scripts.
   - `high`-risk remote installs are blocked by default across the CLI, Web UI, and MCP server until explicitly acknowledged.
   - **Important limitation:** Static analysis catches common malicious patterns, but is **not** a sandbox or formal verification. Always manually inspect scripts before running them.
2. **No Automatic Script Execution:**
   - Indexing, searching, auditing, diffing, and previewing never execute bundled `scripts/`.
3. **Loopback-Only Web UI & CSRF Protection:**
   - The local HTTP API binds exclusively to `127.0.0.1` and enforces loopback `Host` and `Origin` validation on all mutating (`POST`, `PUT`, `DELETE`) requests.
   - Markdown previews escape raw HTML and disallow non-HTTP(S) links.
4. **Path Traversal & Config Safety:**
   - Skill names are strictly validated against the Agent Skills spec (`^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$`) and every file read/write verifies canonical directory containment.
   - `skill-search setup` supports `--dry-run` and creates timestamped `.bak` backups before modifying existing MCP config files.

## Reporting a Vulnerability

If you discover a security vulnerability (such as a path traversal bypass, CSRF bypass, or command injection vector), please report it privately to the repository maintainers via GitHub Security Advisories rather than opening a public issue.
