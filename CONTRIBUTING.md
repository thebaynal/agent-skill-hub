# Contributing to `skill-search`

Thank you for your interest in contributing to `skill-search`!

## Development Setup

Requirements:
- **Node.js >= 20** (Node 22 LTS recommended)
- **Git**

```bash
npm ci
npm run check
```

For active UI development, run the API server and Vite dev server in separate terminals:

```bash
npm run dev:ui   # http://127.0.0.1:4321
npm run dev:web  # http://127.0.0.1:5173 (proxies /api -> 4321)
```

## Project Layout

- `src/core/` — Shared engine (agent path adapters, parser, local/Git/GitHub/registry sources, static trust auditor, diff engine, MiniSearch index, installer, setup manager)
- `src/mcp/` — Stdio MCP server (`@modelcontextprotocol/sdk`)
- `src/server/` — Loopback Hono HTTP API & static UI server
- `src/cli/` — Commander CLI entrypoint
- `web/` — React + Vite + Tailwind CSS dashboard
- `plugin/` — Bundled meta-skill template for progressive MCP usage
- `tests/` — Vitest unit and integration test suites

## Adding Trust Audit Rules

Static security rules live in `src/core/audit.ts`. When adding a new detection rule:
1. Keep regexes scoped (`all`, `markdown`, or `script`) to avoid false positives on benign documentation.
2. Assign an accurate `severity` (`low`, `medium`, or `high`) and `category`.
3. Add both positive and negative test cases in `tests/audit.test.ts`.

## Pull Request Checklist

- Run `npm run check` (`typecheck` + `build` + `test`) and ensure all tests pass.
- Never execute untrusted remote scripts during indexing, auditing, or tests.
- Keep all filesystem tests isolated inside temporary directories (`os.tmpdir()`).
