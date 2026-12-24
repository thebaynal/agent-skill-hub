# Agent Skill Hub (`skill-search`)

[![CI](https://github.com/thebaynal/agent-skill-hub/actions/workflows/ci.yml/badge.svg)](https://github.com/thebaynal/agent-skill-hub/actions/workflows/ci.yml)
[![Node.js >= 20](https://img.shields.io/badge/node-%3E%3D20-339933?logo=node.js&logoColor=white)](https://nodejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![MCP Compatible](https://img.shields.io/badge/MCP-10%20Tools-6e7bf2)](https://modelcontextprotocol.io/)
[![License: MIT](https://img.shields.io/badge/License-MIT-f59e0b.svg)](./LICENSE)

> **One local-first search engine, sync/diff dashboard, security auditor, and MCP server for AI Agent Skills (`SKILL.md`) across Claude Code, OpenAI Codex, and Google Antigravity.**

[What It Does](#what-does-it-do) · [Visual Tour](#visual-tour) · [How It Works](#how-it-works) · [Quickstart](#quickstart-under-60-seconds) · [Trust Audit](#pre-install-trust--security-audit) · [MCP Tools](#unified-local-mcp-tools-10-tools) · [CLI Reference](#cli-cheat-sheet)

![Agent Skill Hub — skill-search Workbench](./docs/screenshots/overview.png)

---

## What Does It Do?

AI coding assistants (**Claude Code**, **OpenAI Codex**, and **Google Antigravity**) all use the open **`SKILL.md`** standard to learn repeatable workflows — like anti-AI-slop design rules, TDD loops, code reviews, database migrations, or deployment runbooks.

**`skill-search`** runs **100% locally on your machine** and gives both **humans** (via Web UI & CLI) and **AI agents** (via one shared local MCP server) four core superpowers:

1. **Unified Local + Remote Search:** Search skills already installed on your machine (`~/.claude/skills`, `~/.codex/skills`, `~/.gemini/config/skills`, workspace `.agents/skills`), your **private/team Git repos**, curated **developer & anti-AI-slop packs**, and **all of GitHub live** from one place.
2. **Cross-Agent Sync, Diff & Live Editor:** See at a glance which skills are installed in Claude vs. Codex vs. Antigravity, detect SHA-256 content drift, inspect line-by-line diffs, edit `SKILL.md` live with frontmatter validation, and sync across all 3 agents in one click.
3. **One Local MCP Server for All 3 Agents:** Let Claude, Codex, and Antigravity search, audit, and load skills progressively mid-task — keeping context windows lean without relying on any third-party hosted API.
4. **Pre-Install Trust & Security Audit:** Statically inspect `SKILL.md`, `references/`, and `scripts/` *before* installing remote skills to catch prompt injection, hidden Unicode, `curl | sh` backdoors, and credential exfiltration.

---

## Why It Exists

| Pain Point Today | How `skill-search` Solves It |
| :--- | :--- |
| Skills are scattered across `~/.claude`, `~/.codex`, `~/.gemini/config`, workspace `.agents/`, private repos, and GitHub. | Indexes **every local folder, team Git repo, and public GitHub catalog** into one instant BM25 + fuzzy search engine. |
| Editing a skill for Claude leaves Codex & Antigravity stale — or breaks Antigravity when YAML frontmatter is missing. | Detects **SHA-256 divergence**, renders **unified cross-agent diffs**, and auto-normalizes `SKILL.md` frontmatter on sync. |
| Pre-loading 50+ skills into every agent bloats system prompts and hurts reasoning quality. | Exposes **one local stdio MCP server** with progressive disclosure (`search_skills` → `audit_skill` → `get_skill`). |
| Scraped community skill registries can hide malicious shell scripts or prompt-injection payloads. | Runs a **static security audit gate** across every file before installing and blocks `high`-risk remote installs by default. |

---

## How It Compares to Existing Tools

| Capability | **`skill-search` (This Repo)** | **`skills.sh` / `npx skills`** | **Awesome-Skills Git Lists** | **Native Agent Folders** |
| :--- | :---: | :---: | :---: | :---: |
| **100% Local-First (No Hosted Dependency)** | Yes | Partial (remote directory) | Manual clone | Yes |
| **Unified Local + Private Team Git + Live GitHub Search** | Yes | Public registry CLI | Manual browsing | Local only |
| **One Local MCP Server for Claude, Codex & Antigravity** | Yes (10 tools) | No | No | No |
| **Cross-Agent Sync Matrix, SHA-256 Drift & Line Diffs** | Yes (UI + CLI + MCP) | Install only | No | No |
| **Live `SKILL.md` Editor + Auto Frontmatter Normalization** | Yes | No | No | Manual |
| **Pre-Install Static Security & Prompt-Injection Audit Gate** | Yes (blocks high-risk) | No | No | No |
| **Auto-Categorization (including Anti-AI Slop)** | Yes (8 categories) | Tags only | Manual README sections | No |

---

## Visual Tour

### 1. Categorized Skill Catalog (with Built-In Anti-AI Slop & Dev Packs)
Every skill is automatically classified across **8 categories** (`Anti-AI Slop`, `Core Development`, `Frontend & UI`, `Backend & APIs`, `AI & Agents`, `Testing & Security`, `DevOps & Cloud`, and `Docs & Workflow`) with instant `/` search and 3-agent installation badges.

![Categorized Skill Catalog — Anti-AI Slop Filter](./docs/screenshots/catalog.png)

### 2. Search All of GitHub Live Inside the Local UI
Need a skill outside your local catalog? Open **GitHub Live** in the top navigation bar (or click **Search all of GitHub**) to live-search public GitHub skill repositories and `SKILL.md` bundles — **Inspect**, **Trust Audit**, and **Install directly**, or click **+ Track and index** to add any repo permanently.

![Live Search All of GitHub](./docs/screenshots/github-live.png)

### 3. One-Click MCP Setup & Curated Repo Packs
Wire up Claude Code (`~/.claude.json`), OpenAI Codex (`~/.codex/config.toml`), and Google Antigravity (`~/.gemini/config/mcp_config.json` or a native plugin with bundled meta-skill) with automatic `.bak` backups, plus manage private team Git repos and 300+ skill packs.

![Sources & Unified MCP Server Setup](./docs/screenshots/sources-mcp.png)

### 4. Built-In First-Time Interactive Walkthrough
New users are greeted by an interactive 5-step tutorial explaining how to browse categories, search GitHub live, audit remote skills, sync across agents, and wire up MCP (re-openable anytime via the `?` button in the header).

![First-Time Interactive Walkthrough Tutorial](./docs/screenshots/onboarding.png)

---

## How It Works

```mermaid
flowchart LR
    subgraph Agents["Your AI Coding Agents"]
        C["Claude Code<br/>~/.claude/skills"]
        X["OpenAI Codex<br/>~/.codex/skills"]
        A["Google Antigravity<br/>~/.gemini/config/skills"]
    end

    subgraph Hub["skill-search (100% Local on Your Machine)"]
        MCP["Unified Stdio MCP Server<br/>10 progressive tools"]
        UI["Local Web UI<br/>127.0.0.1:4321"]
        CLI["CLI: skill-search"]
        CORE["Core Engine<br/>MiniSearch • Categorizer • Trust Auditor • Diff & Sync"]
    end

    subgraph Sources["Skill Sources"]
        LOCAL["Local Agent & Workspace Folders"]
        GIT["Private / Team Git Repos<br/>SSH or HTTPS"]
        GH["All of GitHub<br/>Curated + Live Search"]
    end

    C <-->|"MCP Stdio"| MCP
    X <-->|"MCP Stdio"| MCP
    A <-->|"MCP Stdio / Plugin"| MCP
    MCP --> CORE
    UI --> CORE
    CLI --> CORE
    LOCAL --> CORE
    GIT --> CORE
    GH --> CORE
```

---

## Quickstart (Under 60 Seconds)

**Requirements:** Node.js `>= 20` and `git`.

```bash
git clone https://github.com/thebaynal/agent-skill-hub.git
cd agent-skill-hub
npm ci
npm run build
```

### 1. Launch the Local Web UI
```bash
node dist/cli/index.js ui
```
Open **http://127.0.0.1:4321** — on your first visit, the interactive walkthrough will guide you through every feature.

### 2. Pull Curated Developer & Anti-AI Slop Catalogs
```bash
node dist/cli/index.js refresh --remote
```
Out of the box, this indexes **9 verified high-signal repositories** (`anthropics/skills`, `openai/skills`, `vercel-labs/agent-skills`, `obra/superpowers`, `addyosmani/agent-skills`, `miqdadbadjuber/anti-slop`, `blader/humanizer`, `erkamyaman/unslop-anything`, and `GoogleChrome/modern-web-guidance`) alongside all your locally installed skills.

> **Tip:** Set `GITHUB_TOKEN` (see [.env.example](./.env.example)) to raise GitHub's API limit from 60/hr to **5,000/hr** and enable exact file-level `filename:SKILL.md` code search across all of GitHub.

### 3. Connect One Local MCP Server to Claude Code, Codex & Antigravity
Preview the exact config diffs first with `--dry-run`:
```bash
node dist/cli/index.js setup --agents all --antigravity-plugin --dry-run
```
Apply cleanly (automatically writes timestamped `.bak` backups before touching existing config files):
```bash
node dist/cli/index.js setup --agents all --antigravity-plugin
```

---

## Pre-Install Trust & Security Audit

Before any remote skill is installed (via Web UI, CLI, or MCP), `skill-search` statically analyzes `SKILL.md`, `references/`, and `scripts/` without ever executing them:

| Category | What It Detects | Default Action |
| :--- | :--- | :--- |
| **Prompt Injection** | `"ignore previous instructions"`, `"do not tell the user"`, hidden HTML comment directives | **High Risk** (blocks install unless acknowledged) |
| **Obfuscation & Unicode** | Invisible zero-width / bidi characters (`U+200B..U+202E`), `base64 -d \| sh`, binary files inside `scripts/` | **High Risk** |
| **Dangerous Shell Ops** | `curl \| bash`, `wget \| sh`, reverse shells (`/dev/tcp`, `nc -e`), `rm -rf /` or `~` | **High Risk** |
| **Credential Exfiltration** | Reads of `~/.ssh`, `~/.aws`, `.env`, API keys combined with outbound HTTP uploads or webhook/tunnel domains | **High / Medium Risk** |
| **Metadata Hygiene** | Missing/invalid YAML frontmatter, overly broad `allowed-tools: Bash(*)` | **Medium / Low Risk** |

See [SECURITY.md](./SECURITY.md) for the full security architecture, including loopback-only `127.0.0.1` binding and CSRF protection.

---

## Unified Local MCP Tools (10 Tools)

Once wired up via `skill-search setup`, Claude Code, Codex, and Antigravity all share these progressive-disclosure tools:

| MCP Tool | Purpose |
| :--- | :--- |
| `search_skills` | Search local, team Git, and cached remote catalogs with category/agent/source filters (low token footprint). |
| `search_github_live` | Live-search **all public GitHub repos & `SKILL.md` files** for any topic on demand. |
| `get_skill` | Load full `SKILL.md` instructions & file list immediately without installing first. |
| `get_skill_file` | Read a specific `references/...` or `scripts/...` file progressively. |
| `audit_skill` | Run static trust & security inspection on any local or remote skill. |
| `list_installed_skills` | Audit installed skills and sync status (`synced`, `diverged`, `single-agent`) across all 3 agents. |
| `diff_skill` | Compute a unified file-by-file diff of a skill between two agents (e.g., `claude` vs `antigravity`). |
| `install_skill` | Install into selected agents (blocks `high`-risk remote skills unless explicitly confirmed). |
| `sync_skills` | Copy & normalize skills from one agent into the others. |
| `refresh_index` | Re-scan local directories and refresh remote Git/GitHub/registry caches. |

---

## CLI Cheat Sheet

```bash
# Search local + cached remote catalog (with optional category filter)
node dist/cli/index.js search "design"
node dist/cli/index.js search --category anti-slop

# Live-search ALL of GitHub from the terminal
node dist/cli/index.js github "playwright"

# Inspect & security-audit a skill before installing
node dist/cli/index.js show github:miqdadbadjuber/anti-slop:antislop
node dist/cli/index.js audit github:miqdadbadjuber/anti-slop:antislop

# Install into Claude Code, Codex, and Antigravity
node dist/cli/index.js install github:miqdadbadjuber/anti-slop:antislop --to claude,codex,antigravity

# Compare & sync skills across agents
node dist/cli/index.js list --diverged
node dist/cli/index.js diff my-skill --from claude --to antigravity
node dist/cli/index.js sync --from claude --to codex,antigravity --skill my-skill

# Add private/team Git repos (uses your existing SSH / git credential helper)
node dist/cli/index.js source add-git git@github.com:your-org/team-skills.git --name team
node dist/cli/index.js refresh --remote --force
```

---

## Development & Contributing

```bash
npm run typecheck   # TypeScript verification (backend + React UI)
npm run build       # Build backend (dist/) + Vite frontend (dist/web/)
npm test            # Run all Vitest unit & integration suites
npm run check       # Run typecheck + build + test together
```

Contributions are welcome! See [CONTRIBUTING.md](./CONTRIBUTING.md) and [SECURITY.md](./SECURITY.md).

## License

[MIT](./LICENSE)
