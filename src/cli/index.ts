#!/usr/bin/env node
import { Command } from "commander";
import { SkillSearchService } from "../core/service.js";
import { ALL_AGENTS, type AgentId, type SkillScope } from "../core/types.js";
import { startMcpServer } from "../mcp/server.js";
import { startWebServer } from "../server/api.js";

function parseAgentsList(value: string): AgentId[] {
  if (value.trim().toLowerCase() === "all") return [...ALL_AGENTS];
  const parts = value
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const valid: AgentId[] = [];
  for (const p of parts) {
    if (p === "claude" || p === "codex" || p === "antigravity") {
      valid.push(p);
    } else {
      throw new Error(`Unknown agent "${p}". Expected claude, codex, antigravity, or all.`);
    }
  }
  return Array.from(new Set(valid));
}

function parseScope(value: string): SkillScope {
  if (value === "global" || value === "workspace") return value;
  throw new Error(`Invalid scope "${value}". Expected "global" or "workspace".`);
}

function formatAgentsSummary(installs: {
  global: Record<AgentId, { installed: boolean }>;
  workspace: Record<AgentId, { installed: boolean }>;
}): string {
  const tags: string[] = [];
  for (const a of ALL_AGENTS) {
    const g = installs.global[a].installed;
    const w = installs.workspace[a].installed;
    if (g && w) tags.push(`${a}(G+W)`);
    else if (g) tags.push(`${a}(G)`);
    else if (w) tags.push(`${a}(W)`);
  }
  return tags.length > 0 ? tags.join(", ") : "—";
}

const program = new Command();
const service = new SkillSearchService();

program
  .name("skill-search")
  .description("Unified local + remote search, sync, diff, trust-audit, and MCP server for Claude, Codex, and Antigravity skills")
  .version("0.1.0");

program
  .command("search")
  .argument("[query]", "Search keywords", "")
  .option("-s, --source <type>", "Filter source: all|local|remote|git|github|registry", "all")
  .option("-c, --category <category>", "Filter category: anti-slop|development|frontend-ui|backend-api|ai-agents|testing-security|devops-cloud|docs-workflow")
  .option("-a, --agent <agent>", "Filter installed in agent: claude|codex|antigravity")
  .option("--installed", "Show only installed skills", false)
  .option("--diverged", "Show only diverged cross-agent skills", false)
  .option("-n, --limit <n>", "Max results", "25")
  .option("--json", "Output JSON", false)
  .action(async (query, opts) => {
    const results = await service.search({
      query,
      source: opts.source,
      category: opts.category,
      agent: opts.agent,
      installedOnly: Boolean(opts.installed),
      syncStatus: opts.diverged ? "diverged" : undefined,
      limit: Number.parseInt(opts.limit, 10) || 25
    });

    if (opts.json) {
      console.log(JSON.stringify(results, null, 2));
      return;
    }

    if (results.length === 0) {
      console.log("No matching skills found. Try `skill-search refresh --remote` or `skill-search github <query>`.");
      return;
    }

    for (const { skill } of results) {
      const agents = formatAgentsSummary(skill.installs);
      const flags = [
        skill.category.toUpperCase(),
        skill.sourceType.toUpperCase(),
        skill.syncStatus !== "uninstalled" ? skill.syncStatus.toUpperCase() : null,
        skill.hasScripts ? "SCRIPTS" : null
      ]
        .filter(Boolean)
        .join(" | ");
      console.log(`${skill.id}  [${flags}]`);
      console.log(`  ${skill.description}`);
      console.log(`  Agents: ${agents}  Source: ${skill.sourceRef}`);
    }
  });

program
  .command("github")
  .description("Live-search ALL public GitHub repositories & SKILL.md files")
  .argument("<query>", "Search query")
  .option("-n, --limit <n>", "Max results", "15")
  .option("--json", "Output JSON", false)
  .action(async (query, opts) => {
    const res = await service.searchGitHubLive(query, Number.parseInt(opts.limit, 10) || 15);
    if (opts.json) {
      console.log(JSON.stringify(res, null, 2));
      return;
    }
    if (res.warning) console.log(`Note: ${res.warning}\n`);
    console.log(`Found ${res.skills.length} skill(s) across ${res.repos.length} GitHub repo(s):`);
    for (const s of res.skills) {
      console.log(`  ${s.id}  [${s.category}]`);
      console.log(`    ${s.description}`);
    }
    if (res.repos.length > 0) {
      console.log("\nMatching Repositories:");
      for (const r of res.repos) {
        console.log(`  ★ ${String(r.stars).padStart(6)}  ${r.repo}${r.tracked ? " [TRACKED]" : ""} — ${r.description}`);
      }
    }
  });

program
  .command("list")
  .description("List installed skills across Claude Code, Codex, and Antigravity")
  .option("-a, --agent <agent>", "Filter by agent: claude|codex|antigravity")
  .option("--scope <scope>", "Filter by scope: global|workspace")
  .option("--diverged", "Only show diverged skills", false)
  .option("--json", "Output JSON", false)
  .action(async (opts) => {
    let skills = await service.listInstalled(opts.agent, opts.scope);
    if (opts.diverged) {
      skills = skills.filter((s) => s.syncStatus === "diverged");
    }
    if (opts.json) {
      console.log(JSON.stringify(skills, null, 2));
      return;
    }
    if (skills.length === 0) {
      console.log("No installed skills found.");
      return;
    }
    for (const s of skills) {
      console.log(`${s.name.padEnd(28)} ${s.syncStatus.padEnd(14)} ${formatAgentsSummary(s.installs)}`);
    }
  });

program
  .command("show")
  .description("Display SKILL.md and file list for a skill")
  .argument("<id>", "Skill ID or name")
  .action(async (id) => {
    const detail = await service.getSkillDetail(id);
    console.log(`# ${detail.skill.name} (${detail.skill.id})`);
    console.log(`Source: ${detail.skill.sourceType} — ${detail.skill.sourceRef}`);
    console.log(`Files:  ${detail.skill.files.join(", ")}`);
    console.log(`Sync:   ${detail.skill.syncStatus} (${formatAgentsSummary(detail.skill.installs)})`);
    console.log("---");
    console.log(detail.markdown);
  });

program
  .command("audit")
  .description("Run trust and security inspection on a skill's SKILL.md and bundled scripts")
  .argument("<id>", "Skill ID or name")
  .option("--json", "Output JSON", false)
  .action(async (id, opts) => {
    const report = await service.audit(id);
    if (opts.json) {
      console.log(JSON.stringify(report, null, 2));
      return;
    }
    console.log(`Audit Report: ${report.skillName} (${report.skillId})`);
    console.log(`Risk Level:   ${report.riskLevel.toUpperCase()} (score: ${report.score}/100)`);
    console.log(`Summary:      ${report.summary}`);
    if (report.findings.length > 0) {
      console.log("\nFindings:");
      for (const f of report.findings) {
        const loc = f.line ? `${f.file}:${f.line}` : f.file;
        console.log(`  [${f.severity.toUpperCase()}] (${f.category}) ${loc} — ${f.message}`);
        if (f.snippet) console.log(`    > ${f.snippet}`);
      }
    }
    if (report.riskLevel === "high") {
      process.exitCode = 2;
    }
  });

program
  .command("diff")
  .description("Diff a locally installed skill between two agents")
  .argument("<skillName>", "Skill directory name")
  .requiredOption("--from <agent>", "Source agent: claude|codex|antigravity")
  .requiredOption("--to <agent>", "Target agent: claude|codex|antigravity")
  .option("--scope <scope>", "Scope: global|workspace", "global")
  .option("--json", "Output JSON", false)
  .action(async (skillName, opts) => {
    const [from] = parseAgentsList(opts.from);
    const [to] = parseAgentsList(opts.to);
    const diff = await service.diff(skillName, from, to, parseScope(opts.scope));
    if (opts.json) {
      console.log(JSON.stringify(diff, null, 2));
      return;
    }
    if (diff.identical) {
      console.log(`Skill "${diff.skillName}" is identical between ${from} and ${to} (${diff.scope}).`);
      return;
    }
    for (const file of diff.files) {
      if (file.status === "unchanged") continue;
      console.log(`\n=== ${file.file} [${file.status.toUpperCase()}] ===`);
      if (file.patch) console.log(file.patch);
    }
  });

program
  .command("install")
  .description("Install a skill into Claude Code, Codex, and/or Antigravity (with pre-install trust audit)")
  .argument("<id>", "Skill ID or name")
  .option("--to <agents>", "Comma-separated agents or 'all'", "all")
  .option("--scope <scope>", "Scope: global|workspace", "global")
  .option("--force", "Acknowledge high-risk audit findings and install anyway", false)
  .action(async (id, opts) => {
    const targets = parseAgentsList(opts.to);
    const scope = parseScope(opts.scope);
    const res = await service.install(id, {
      targets,
      scope,
      acknowledgeRisk: Boolean(opts.force)
    });

    if (res.blockedByAudit) {
      console.error(`BLOCKED BY TRUST AUDIT: ${res.audit.summary}`);
      for (const f of res.audit.findings) {
        const loc = f.line ? `${f.file}:${f.line}` : f.file;
        console.error(`  [${f.severity.toUpperCase()}] ${loc} — ${f.message}`);
      }
      console.error("Inspect files with `skill-search show <id>` and re-run with `--force` only if you trust this skill.");
      process.exitCode = 2;
      return;
    }

    console.log(`Installed "${res.skillName}" (audit: ${res.audit.riskLevel.toUpperCase()} risk):`);
    for (const t of res.targets) {
      console.log(`  - ${t.agent}: ${t.path}`);
    }
  });

program
  .command("uninstall")
  .description("Uninstall a skill from selected agents")
  .argument("<skillName>", "Skill name")
  .option("--from <agents>", "Comma-separated agents or 'all'", "all")
  .option("--scope <scope>", "Scope: global|workspace", "global")
  .action(async (skillName, opts) => {
    const targets = parseAgentsList(opts.from);
    const res = await service.uninstall(skillName, targets, parseScope(opts.scope));
    for (const r of res) {
      console.log(`  - ${r.agent}: ${r.removed ? "removed" : "not installed"} (${r.path})`);
    }
  });

program
  .command("sync")
  .description("Sync skills from one agent to other agents")
  .requiredOption("--from <agent>", "Source agent: claude|codex|antigravity")
  .requiredOption("--to <agents>", "Target agents (comma-separated or 'all')")
  .option("--skill <name>", "Sync a single skill (omit to sync all skills from source agent)")
  .option("--scope <scope>", "Scope: global|workspace", "global")
  .action(async (opts) => {
    const [from] = parseAgentsList(opts.from);
    const to = parseAgentsList(opts.to).filter((a) => a !== from);
    const scope = parseScope(opts.scope);
    if (opts.skill) {
      const res = await service.sync(opts.skill, from, to, scope);
      console.log(`Synced "${res.skillName}" from ${from} to ${res.targets.map((t) => t.agent).join(", ")}.`);
      return;
    }
    const results = await service.syncAllFrom(from, to, scope);
    console.log(`Synced ${results.length} skill(s) from ${from} to ${to.join(", ")}.`);
  });

const sourceCmd = program.command("source").description("Manage GitHub, private/team Git, and JSON registry sources");

sourceCmd
  .command("list")
  .action(async () => {
    const cfg = await service.getConfig();
    console.log("GitHub Repos:", cfg.githubRepos.join(", ") || "(none)");
    console.log("Private/Team Git Repos:");
    for (const g of cfg.gitRepos) console.log(`  - ${g.name}: ${g.url}${g.branch ? ` (${g.branch})` : ""}`);
    if (cfg.gitRepos.length === 0) console.log("  (none)");
    console.log("JSON Registries:");
    for (const r of cfg.registries) console.log(`  - ${r.name}: ${r.url}`);
    if (cfg.registries.length === 0) console.log("  (none)");
  });

sourceCmd
  .command("add-github")
  .argument("<repo>", "GitHub repository in owner/repo format")
  .action(async (repo) => {
    await service.addGithubRepo(repo);
    console.log(`Added GitHub repo: ${repo}`);
  });

sourceCmd
  .command("add-git")
  .argument("<url>", "Git clone URL (SSH, HTTPS, or local path)")
  .option("--name <name>", "Display name", "")
  .option("--branch <branch>", "Branch name")
  .action(async (url, opts) => {
    await service.addGitRepo({ name: opts.name, url, branch: opts.branch });
    console.log(`Added Git repo: ${url}`);
  });

sourceCmd
  .command("add-registry")
  .argument("<url>", "Registry JSON URL")
  .option("--name <name>", "Display name", "")
  .action(async (url, opts) => {
    await service.addRegistry({ name: opts.name, url });
    console.log(`Added registry: ${url}`);
  });

sourceCmd
  .command("remove")
  .argument("<ref>", "Repository name, owner/repo, or URL")
  .action(async (ref) => {
    await service.removeSource(ref);
    console.log(`Removed source: ${ref}`);
  });

program
  .command("refresh")
  .description("Refresh local skill scan and remote catalogs")
  .option("--remote", "Fetch remote Git, GitHub, and registry sources", true)
  .option("--local-only", "Only re-scan local agent directories", false)
  .option("--force", "Bypass cache TTL for remote sources", false)
  .action(async (opts) => {
    const includeRemote = opts.localOnly ? false : Boolean(opts.remote);
    const summary = await service.refresh({ includeRemote, forceRemote: Boolean(opts.force) });
    console.log(`Indexed ${summary.totalCount} skills (${summary.localCount} local, ${summary.remoteCount} remote).`);
    for (const err of summary.errors) {
      console.error(`  Warning [${err.source}]: ${err.error}`);
    }
  });

program
  .command("mcp")
  .description("Start the unified Stdio MCP server for Claude Code, Codex, and Antigravity")
  .action(async () => {
    await startMcpServer(service);
  });

program
  .command("ui")
  .description("Start the local Web UI & REST API server (127.0.0.1)")
  .option("-p, --port <port>", "Port number", "4321")
  .action(async (opts) => {
    const port = Number.parseInt(opts.port, 10) || 4321;
    await startWebServer(service, port);
  });

program
  .command("setup")
  .description("Register the local skill-search MCP server in Claude Code, Codex, and/or Antigravity")
  .option("--agents <agents>", "Comma-separated agents or 'all'", "all")
  .option("--dry-run", "Preview changes without modifying config files", false)
  .option("--antigravity-plugin", "Install as a native Antigravity plugin with bundled meta-skill", false)
  .action(async (opts) => {
    const agents = parseAgentsList(opts.agents);
    const actions = await service.applySetup({
      agents,
      dryRun: Boolean(opts.dryRun),
      antigravityPlugin: Boolean(opts.antigravityPlugin)
    });
    for (const a of actions) {
      console.log(`[${a.agent}] ${a.action} -> ${a.targetPath}`);
      if (a.backupPath) console.log(`  Backup created: ${a.backupPath}`);
      if (opts.dryRun) {
        console.log("--- Preview ---");
        console.log(a.preview);
      }
    }
  });

program.parseAsync(process.argv).catch((err) => {
  console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
