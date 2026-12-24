import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { SkillSearchService } from "../core/service.js";
import type { AgentId } from "../core/types.js";

const AgentEnum = z.enum(["claude", "codex", "antigravity"]);
const ScopeEnum = z.enum(["global", "workspace"]);
const CategoryEnum = z.enum([
  "all",
  "anti-slop",
  "development",
  "frontend-ui",
  "backend-api",
  "ai-agents",
  "testing-security",
  "devops-cloud",
  "docs-workflow"
]);

function jsonResult(data: unknown, isError = false) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(data, null, 2)
      }
    ],
    ...(isError ? { isError: true } : {})
  };
}

export function createSkillSearchMcpServer(service: SkillSearchService): McpServer {
  const server = new McpServer({
    name: "skill-search",
    version: "0.1.0"
  });

  server.registerTool(
    "search_skills",
    {
      description:
        "Search Agent Skills across locally installed Claude Code, Codex, and Antigravity folders, private/team Git repos, and public registries. Returns compact metadata to keep context usage low; call get_skill to load full instructions.",
      inputSchema: {
        query: z.string().optional().describe("Search keywords (omit to list top skills)"),
        source: z
          .enum(["all", "local", "remote", "git", "github", "registry"])
          .optional()
          .describe("Filter by source type"),
        category: CategoryEnum.optional().describe(
          "Filter by skill category (anti-slop, development, frontend-ui, backend-api, ai-agents, testing-security, devops-cloud, docs-workflow)"
        ),
        agent: AgentEnum.optional().describe("Filter skills installed in a specific agent"),
        installedOnly: z.boolean().optional().describe("Only return locally installed skills"),
        syncStatus: z
          .enum(["uninstalled", "single-agent", "synced", "diverged"])
          .optional()
          .describe("Filter by cross-agent sync status"),
        limit: z.number().int().min(1).max(100).optional().describe("Max results (default 15)")
      }
    },
    async ({ query, source, category, agent, installedOnly, syncStatus, limit }) => {
      try {
        const results = await service.search({
          query,
          source,
          category,
          agent,
          installedOnly,
          syncStatus,
          limit: limit ?? 15
        });

        return jsonResult({
          count: results.length,
          results: results.map(({ skill, score }) => ({
            id: skill.id,
            name: skill.name,
            category: skill.category,
            description: skill.description,
            sourceType: skill.sourceType,
            sourceRef: skill.sourceRef,
            syncStatus: skill.syncStatus,
            installedAgents: {
              global: (["claude", "codex", "antigravity"] as AgentId[]).filter(
                (a) => skill.installs.global[a].installed
              ),
              workspace: (["claude", "codex", "antigravity"] as AgentId[]).filter(
                (a) => skill.installs.workspace[a].installed
              )
            },
            hasScripts: skill.hasScripts,
            hasReferences: skill.hasReferences,
            tags: skill.tags,
            score
          }))
        });
      } catch (err) {
        return jsonResult({ error: err instanceof Error ? err.message : String(err) }, true);
      }
    }
  );

  server.registerTool(
    "get_skill",
    {
      description:
        "Load the full SKILL.md instructions and file list for a skill ID or name so you can follow its workflow immediately on demand without installing it first.",
      inputSchema: {
        id: z.string().describe("Skill ID (e.g. local:pdf, github:anthropics/skills:pdf) or skill name")
      }
    },
    async ({ id }) => {
      try {
        const detail = await service.getSkillDetail(id);
        return jsonResult({
          id: detail.skill.id,
          name: detail.skill.name,
          sourceType: detail.skill.sourceType,
          sourceRef: detail.skill.sourceRef,
          syncStatus: detail.skill.syncStatus,
          files: detail.skill.files,
          validation: detail.validation,
          markdown: detail.markdown
        });
      } catch (err) {
        return jsonResult({ error: err instanceof Error ? err.message : String(err) }, true);
      }
    }
  );

  server.registerTool(
    "get_skill_file",
    {
      description:
        "Read a specific supporting file (such as references/... or scripts/...) inside a skill bundle for progressive disclosure or security review.",
      inputSchema: {
        id: z.string().describe("Skill ID or name"),
        relativePath: z.string().describe("Relative file path inside the skill directory, e.g. references/api.md")
      }
    },
    async ({ id, relativePath }) => {
      try {
        const file = await service.getSkillFile(id, relativePath);
        return jsonResult(file);
      } catch (err) {
        return jsonResult({ error: err instanceof Error ? err.message : String(err) }, true);
      }
    }
  );

  server.registerTool(
    "audit_skill",
    {
      description:
        "Run static trust and security inspection across a skill's SKILL.md, references, and scripts/ before using or installing it. Detects prompt injection, invisible Unicode, curl|sh and other commands that download and run code, hidden or encoded code, destructive commands, credential access, and data exfiltration, and lists files it did not inspect.",
      inputSchema: {
        id: z.string().describe("Skill ID or name to audit")
      }
    },
    async ({ id }) => {
      try {
        const report = await service.audit(id);
        return jsonResult(report);
      } catch (err) {
        return jsonResult({ error: err instanceof Error ? err.message : String(err) }, true);
      }
    }
  );

  server.registerTool(
    "list_installed_skills",
    {
      description:
        "List locally installed skills across Claude Code, OpenAI Codex, and Google Antigravity, including sync status (synced, diverged, single-agent).",
      inputSchema: {
        agent: AgentEnum.optional().describe("Optional agent filter"),
        scope: ScopeEnum.optional().describe("Optional scope filter (global or workspace)")
      }
    },
    async ({ agent, scope }) => {
      try {
        const skills = await service.listInstalled(agent, scope);
        return jsonResult({
          count: skills.length,
          skills: skills.map((s) => ({
            id: s.id,
            name: s.name,
            description: s.description,
            syncStatus: s.syncStatus,
            installs: s.installs
          }))
        });
      } catch (err) {
        return jsonResult({ error: err instanceof Error ? err.message : String(err) }, true);
      }
    }
  );

  server.registerTool(
    "diff_skill",
    {
      description:
        "Compute a line-by-line diff of a locally installed skill between two agents (e.g., claude vs antigravity) to inspect divergence.",
      inputSchema: {
        skillName: z.string().describe("Skill directory name"),
        fromAgent: AgentEnum.describe("Left-hand agent"),
        toAgent: AgentEnum.describe("Right-hand agent"),
        scope: ScopeEnum.optional().describe("Scope (default: global)")
      }
    },
    async ({ skillName, fromAgent, toAgent, scope }) => {
      try {
        const result = await service.diff(skillName, fromAgent, toAgent, scope ?? "global");
        return jsonResult(result);
      } catch (err) {
        return jsonResult({ error: err instanceof Error ? err.message : String(err) }, true);
      }
    }
  );

  server.registerTool(
    "install_skill",
    {
      description:
        "Install a skill into one or more agents (claude, codex, antigravity) at global or workspace scope. Automatically runs a trust/security audit on remote skills and blocks high-risk installs unless acknowledgeRisk is explicitly true after user approval.",
      inputSchema: {
        id: z.string().describe("Skill ID or name to install"),
        targets: z.array(AgentEnum).min(1).describe("Target agents to install into"),
        scope: ScopeEnum.optional().describe("Install scope (default: global)"),
        acknowledgeRisk: z
          .boolean()
          .optional()
          .describe("Must be true only after presenting high-risk audit findings and getting explicit user confirmation")
      }
    },
    async ({ id, targets, scope, acknowledgeRisk }) => {
      try {
        const result = await service.install(id, {
          targets,
          scope: scope ?? "global",
          acknowledgeRisk: Boolean(acknowledgeRisk)
        });
        return jsonResult(result, Boolean(result.blockedByAudit));
      } catch (err) {
        return jsonResult({ error: err instanceof Error ? err.message : String(err) }, true);
      }
    }
  );

  server.registerTool(
    "sync_skills",
    {
      description:
        "Sync one skill (or all skills) from a source agent to target agents, normalizing SKILL.md frontmatter so Claude, Codex, and Antigravity stay compatible.",
      inputSchema: {
        fromAgent: AgentEnum.describe("Source agent to copy from"),
        toAgents: z.array(AgentEnum).min(1).describe("Target agents to sync to"),
        skillName: z.string().optional().describe("Specific skill name (omit to sync all skills from source agent)"),
        scope: ScopeEnum.optional().describe("Scope (default: global)")
      }
    },
    async ({ fromAgent, toAgents, skillName, scope }) => {
      try {
        const resolvedScope = scope ?? "global";
        if (skillName) {
          const result = await service.sync(skillName, fromAgent, toAgents, resolvedScope);
          return jsonResult(result);
        }
        const results = await service.syncAllFrom(fromAgent, toAgents, resolvedScope);
        return jsonResult({ syncedCount: results.length, results });
      } catch (err) {
        return jsonResult({ error: err instanceof Error ? err.message : String(err) }, true);
      }
    }
  );

  server.registerTool(
    "search_github_live",
    {
      description:
        "Live-search ALL public GitHub repositories and SKILL.md files (beyond locally cached catalogs) for any topic such as anti-slop, rust, playwright, or tailwind. Discovered skills can immediately be passed to audit_skill, get_skill, or install_skill.",
      inputSchema: {
        query: z.string().describe("Search keywords to query across GitHub"),
        limit: z.number().int().min(1).max(30).optional().describe("Max live skills to return (default 15)")
      }
    },
    async ({ query, limit }) => {
      try {
        const result = await service.searchGitHubLive(query, limit ?? 15);
        return jsonResult({
          mode: result.mode,
          authenticated: result.authenticated,
          warning: result.warning,
          skillCount: result.skills.length,
          skills: result.skills.map((s) => ({
            id: s.id,
            name: s.name,
            category: s.category,
            description: s.description,
            sourceRef: s.sourceRef,
            stars: s.stars,
            hasScripts: s.hasScripts
          })),
          repos: result.repos
        });
      } catch (err) {
        return jsonResult({ error: err instanceof Error ? err.message : String(err) }, true);
      }
    }
  );

  server.registerTool(
    "refresh_index",
    {
      description:
        "Re-scan local Claude/Codex/Antigravity skill directories and optionally refresh remote private Git repos, GitHub repos, and registries.",
      inputSchema: {
        includeRemote: z.boolean().optional().describe("Also pull remote Git/GitHub/registry sources (default: false)"),
        forceRemote: z.boolean().optional().describe("Ignore cache TTL and force remote fetch")
      }
    },
    async ({ includeRemote, forceRemote }) => {
      try {
        const summary = await service.refresh({
          includeRemote: Boolean(includeRemote),
          forceRemote: Boolean(forceRemote)
        });
        return jsonResult(summary);
      } catch (err) {
        return jsonResult({ error: err instanceof Error ? err.message : String(err) }, true);
      }
    }
  );

  return server;
}

export async function startMcpServer(service = new SkillSearchService()): Promise<void> {
  const server = createSkillSearchMcpServer(service);
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("[skill-search] MCP server connected on stdio");
}
