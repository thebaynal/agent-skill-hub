import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SkillSearchService } from "../src/core/service.js";
import { createApiApp } from "../src/server/api.js";

describe("local HTTP API", () => {
  let tmpRoot: string;
  let app: ReturnType<typeof createApiApp>;

  beforeEach(async () => {
    tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), "skill-search-api-"));
    const homeDir = path.join(tmpRoot, "home");
    const cwd = path.join(tmpRoot, "ws");
    const dataDir = path.join(tmpRoot, "data");

    const skillDir = path.join(homeDir, ".claude", "skills", "api-tester");
    await fs.mkdir(skillDir, { recursive: true });
    await fs.writeFile(
      path.join(skillDir, "SKILL.md"),
      `---
name: api-tester
description: Verify REST APIs cleanly.
---

# API Tester
Check status codes and response schemas.
`,
      "utf-8"
    );

    const service = new SkillSearchService({ homeDir, cwd, dataDir });
    app = createApiApp(service);
  });

  afterEach(async () => {
    await fs.rm(tmpRoot, { recursive: true, force: true });
  });

  it("supports search, audit, live editing, setup dry-run, and blocks cross-origin mutations", async () => {
    const searchRes = await app.request("http://127.0.0.1:4321/api/skills?q=api");
    expect(searchRes.status).toBe(200);
    const searchJson = (await searchRes.json()) as { count: number };
    expect(searchJson.count).toBe(1);

    const auditRes = await app.request("http://127.0.0.1:4321/api/skills/audit?id=local:api-tester");
    expect(auditRes.status).toBe(200);
    const auditJson = (await auditRes.json()) as { riskLevel: string };
    expect(auditJson.riskLevel).toBe("low");

    // Cross-origin mutation rejected
    const csrfRes = await app.request("http://127.0.0.1:4321/api/skills/api-tester/content", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://evil.example.com"
      },
      body: JSON.stringify({
        content: "---\nname: api-tester\ndescription: Hacked\n---\n",
        targets: ["claude"],
        scope: "global"
      })
    });
    expect(csrfRes.status).toBe(403);

    // Legitimate localhost edit succeeds
    const editRes = await app.request("http://127.0.0.1:4321/api/skills/api-tester/content", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Origin: "http://127.0.0.1:4321"
      },
      body: JSON.stringify({
        content: "---\nname: api-tester\ndescription: Updated description.\n---\n\n# Updated\n",
        targets: ["claude", "antigravity"],
        scope: "global"
      })
    });
    expect(editRes.status).toBe(200);

    // Setup dry-run generates all 3 agent previews without touching disk
    const setupRes = await app.request("http://127.0.0.1:4321/api/setup/apply", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        agents: ["claude", "codex", "antigravity"],
        dryRun: true,
        antigravityPlugin: true
      })
    });
    expect(setupRes.status).toBe(200);
    const setupJson = (await setupRes.json()) as { actions: Array<{ agent: string }> };
    expect(setupJson.actions).toHaveLength(3);
  });
});
