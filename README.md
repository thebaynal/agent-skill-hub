# `skill-search`

A local-first **unified search, cross-agent sync/diff, trust-audit, and MCP server** for Agent Skills (`SKILL.md`) across **Claude Code**, **OpenAI Codex**, and **Google Antigravity**.

## Why `skill-search` Matters

Modern AI coding workflows rarely stick to one agent. Developers regularly switch between **Claude Code**, **OpenAI Codex**, and **Google Antigravity**—and quickly run into four compounding pain points:

1. **Fragmented Skill Locations:** Every agent stores skills in a different place (`~/.claude/skills`, `~/.codex/skills`, `~/.gemini/config/skills`, workspace `.agents/skills`), plus teams keep private skills in internal Git repos while community skills live across GitHub.
2. **Silent Cross-Agent Drift:** Editing a skill for Claude leaves Codex and Antigravity running stale copies—or breaks Antigravity completely when a Claude `SKILL.md` omits required YAML frontmatter.
3. **Context Window Bloat:** Pre-installing dozens of skills across every agent inflates system prompts. One local progressive-disclosure MCP server lets all three agents search and load skills **only when needed**, without relying on a third-party hosted API.
4. **Supply-Chain Risk in Scraped Registries:** Community `SKILL.md` bundles can contain prompt injection, hidden Unicode characters, `curl | sh` payloads, or credential-exfiltrating scripts. Auditing instructions and scripts *before* installation prevents blind trust.

---

## Key Capabilities

- **Unified Local + Remote Search:** Indexes local skills across `~/.claude/skills`, `~/.codex/skills`, `~/.gemini/config/skills`, `~/.gemini/config/plugins/*/skills`, and workspace `.agents/skills`, plus **private/team Git repositories** (using your system `git` SSH/HTTPS credentials), **public GitHub repositories**, and **custom JSON registries**.
- **Cross-Agent Sync, Diff & Editor UI:** See at a glance which skills are installed in Claude vs. Codex vs. Antigravity, detect SHA-256 content divergence, view file-by-file unified diffs, edit `SKILL.md` live with frontmatter validation, and toggle or sync across agents with one click.
- **One Local MCP Server for All 3 Agents:** Exposes 9 progressive-disclosure stdio MCP tools (`search_skills`, `get_skill`, `get_skill_file`, `audit_skill`, `list_installed_skills`, `diff_skill`, `install_skill`, `sync_skills`, `refresh_index`) so agents discover, audit, and follow skills on demand.
- **Pre-Install Trust & Security Audit:** Statically inspects `SKILL.md`, `references/`, and `scripts/` before installing remote skills—blocking `high`-risk installs across CLI, UI, and MCP unless explicitly acknowledged.

---

## Quickstart

**Requirements:** Node.js >= 20 and Git.

```bash
git clone <your-repo-url>
cd skill-search
npm ci
npm run build
```

### 1. Launch the Local Web UI (`http://127.0.0.1:4321`)

```bash
node dist/cli/index.js ui
```

### 2. Index Remote & Team Catalogs

```bash
# Refresh default public GitHub repos (anthropics/skills, openai/skills, vercel-labs/agent-skills)
node dist/cli/index.js refresh --remote

# Optional: add a private/team Git repo (uses your existing SSH keys or git credential helper)
node dist/cli/index.js source add-git git@github.com:your-org/team-skills.git --name team
node dist/cli/index.js refresh --remote --force
```

> **Tip:** Set `GITHUB_TOKEN` (see `.env.example`) to raise the GitHub API rate limit from 60/hr to 5,000/hr.

### 3. Connect One Local MCP Server to Claude Code, Codex & Antigravity

Preview changes safely without touching disk:

```bash
node dist/cli/index.js setup --agents all --antigravity-plugin --dry-run
```

Apply automatically (creates timestamped `.bak` backups before editing existing config files):

```bash
node dist/cli/index.js setup --agents all --antigravity-plugin
```

---

## CLI Reference

```bash
# Search unified local + remote catalog
node dist/cli/index.js search "pdf"
node dist/cli/index.js search --source local --diverged

# Inspect & audit a skill before installing
node dist/cli/index.js show github:anthropics/skills:pdf
node dist/cli/index.js audit github:anthropics/skills:pdf

# Install into Claude, Codex, and Antigravity (auto-audits remote skills first)
node dist/cli/index.js install github:anthropics/skills:pdf --to claude,codex,antigravity --scope global

# Compare & sync skills across agents
node dist/cli/index.js list
node dist/cli/index.js diff my-skill --from claude --to antigravity
node dist/cli/index.js sync --from claude --to codex,antigravity --skill my-skill

# Manage sources
node dist/cli/index.js source list
node dist/cli/index.js source add-github owner/repo
node dist/cli/index.js source add-git git@github.com:org/private-skills.git --name team
node dist/cli/index.js source add-registry https://example.com/registry.json --name community
node dist/cli/index.js source remove <ref>

# Start stdio MCP server directly
node dist/cli/index.js mcp
```

---

## Development & Verification

```bash
npm run typecheck   # TypeScript check for backend (src/) and Web UI (web/)
npm run build       # Compile backend -> dist/ and React UI -> dist/web/
npm test            # Run all Vitest unit & integration suites
npm run check       # Run typecheck + build + test together
```

See [CONTRIBUTING.md](./CONTRIBUTING.md) and [SECURITY.md](./SECURITY.md) for contributor guidelines and the security model.

## License

[MIT](./LICENSE)
