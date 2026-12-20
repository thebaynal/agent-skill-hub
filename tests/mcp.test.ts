import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SkillSearchService } from "../src/core/service.js";
import { createSkillSearchMcpServer } from "../src/mcp/server.js";

describe("unified MCP server", () => {
  let tmpRoot: string;
  let client: Client;

  beforeEach(async () => {
    tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), "skill-search-mcp-"));
    const homeDir = path.join(tmpRoot, "home");
    const cwd = path.join(tmpRoot, "ws");
    const dataDir = path.join(tmpRoot, "data");

    const claudeDir = path.join(homeDir, ".claude", "skills", "docker-debug");
    await fs.mkdir(path.join(claudeDir, "references"), { recursive: true });
    await fs.writeFile(
      path.join(claudeDir, "SKILL.md"),
      `---
name: docker-debug
description: Diagnose failing Docker containers and inspect logs safely.
---

# Docker Debug
Inspect container exit codes and logs.
`,
      "utf-8"
    );
    await fs.writeFile(
      path.join(claudeDir, "references", "commands.md"),
      "docker ps -a\ndocker logs --tail 100 <id>\n",
      "utf-8"
    );

    const service = new SkillSearchService({ homeDir, cwd, dataDir });
    const mcpServer = createSkillSearchMcpServer(service);

    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await mcpServer.connect(serverTransport);

    client = new Client({ name: "test-client", version: "1.0.0" });
    await client.connect(clientTransport);
  });

  afterEach(async () => {
    await client.close();
    await fs.rm(tmpRoot, { recursive: true, force: true });
  });

  it("exposes all progressive-disclosure tools and runs search/get/audit/sync end-to-end", async () => {
    const listed = await client.listTools();
    const names = listed.tools.map((t) => t.name);
    expect(names).toEqual(
      expect.arrayContaining([
        "search_skills",
        "get_skill",
        "get_skill_file",
        "audit_skill",
        "list_installed_skills",
        "diff_skill",
        "install_skill",
        "sync_skills",
        "search_github_live",
        "refresh_index"
      ])
    );

    const searchResp = await client.callTool({
      name: "search_skills",
      arguments: { query: "docker" }
    });
    const searchData = JSON.parse((searchResp.content as Array<{ text: string }>)[0].text);
    expect(searchData.count).toBe(1);
    expect(searchData.results[0].name).toBe("docker-debug");

    const fileResp = await client.callTool({
      name: "get_skill_file",
      arguments: { id: "local:docker-debug", relativePath: "references/commands.md" }
    });
    const fileData = JSON.parse((fileResp.content as Array<{ text: string }>)[0].text);
    expect(fileData.content).toContain("docker ps -a");

    const auditResp = await client.callTool({
      name: "audit_skill",
      arguments: { id: "local:docker-debug" }
    });
    const auditData = JSON.parse((auditResp.content as Array<{ text: string }>)[0].text);
    expect(auditData.riskLevel).toBe("low");

    const syncResp = await client.callTool({
      name: "sync_skills",
      arguments: { fromAgent: "claude", toAgents: ["codex", "antigravity"], skillName: "docker-debug" }
    });
    const syncData = JSON.parse((syncResp.content as Array<{ text: string }>)[0].text);
    expect(syncData.targets).toHaveLength(2);
  });
});
