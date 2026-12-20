import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseToml } from "smol-toml";
import { getAgentPaths } from "./agents.js";
import {
  ALL_AGENTS,
  type AgentId,
  type AgentSetupInfo,
  type RuntimeContext,
  type SkillRecord
} from "./types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PACKAGE_ROOT = path.resolve(__dirname, "..", "..");

export interface McpCommandSpec {
  command: string;
  args: string[];
}

export interface SetupApplyOptions {
  agents: AgentId[];
  dryRun?: boolean;
  antigravityPlugin?: boolean;
}

export interface SetupActionResult {
  agent: AgentId;
  targetPath: string;
  action: "created" | "updated" | "unchanged" | "would-create" | "would-update";
  backupPath?: string;
  preview: string;
}

export function getMcpCommandSpec(): McpCommandSpec {
  const distCli = path.join(PACKAGE_ROOT, "dist", "cli", "index.js");
  return {
    command: process.execPath,
    args: [distCli, "mcp"]
  };
}

export function renderAgentMcpSnippet(agent: AgentId, spec = getMcpCommandSpec()): string {
  if (agent === "codex") {
    const escapedCmd = JSON.stringify(spec.command);
    const escapedArgs = spec.args.map((a) => JSON.stringify(a)).join(", ");
    return `[mcp_servers.skill-search]\ncommand = ${escapedCmd}\nargs = [${escapedArgs}]`;
  }

  return JSON.stringify(
    {
      mcpServers: {
        "skill-search": {
          command: spec.command,
          args: spec.args
        }
      }
    },
    null,
    2
  );
}

async function isMcpConfigured(agent: AgentId, ctx: RuntimeContext): Promise<boolean> {
  const paths = getAgentPaths(agent, ctx);
  try {
    if (agent === "antigravity" && paths.antigravityPluginDir) {
      try {
        await fs.access(path.join(paths.antigravityPluginDir, "mcp_config.json"));
        return true;
      } catch {
        // check global mcp_config.json next
      }
    }

    const raw = await fs.readFile(paths.mcpConfigPath, "utf-8");
    if (agent === "codex") {
      const parsed = parseToml(raw) as Record<string, unknown>;
      const servers = parsed.mcp_servers as Record<string, unknown> | undefined;
      return Boolean(servers && typeof servers === "object" && "skill-search" in servers);
    }

    const parsed = JSON.parse(raw) as { mcpServers?: Record<string, unknown> };
    return Boolean(parsed.mcpServers && "skill-search" in parsed.mcpServers);
  } catch {
    return false;
  }
}

export async function getAgentsSetupStatus(
  ctx: RuntimeContext,
  skills: SkillRecord[]
): Promise<AgentSetupInfo[]> {
  const spec = getMcpCommandSpec();
  const results: AgentSetupInfo[] = [];

  for (const agent of ALL_AGENTS) {
    const paths = getAgentPaths(agent, ctx);
    const mcpConfigured = await isMcpConfigured(agent, ctx);
    const installedGlobalCount = skills.filter(
      (s) => s.sourceType === "local" && s.installs.global[agent].installed
    ).length;
    const installedWorkspaceCount = skills.filter(
      (s) => s.sourceType === "local" && s.installs.workspace[agent].installed
    ).length;

    results.push({
      agent,
      label: paths.label,
      globalSkillsDir: paths.globalSkillsDir,
      workspaceSkillsDir: paths.workspaceSkillsDir,
      mcpConfigPath: paths.mcpConfigPath,
      mcpConfigured,
      installedGlobalCount,
      installedWorkspaceCount,
      configSnippet: renderAgentMcpSnippet(agent, spec)
    });
  }

  return results;
}

async function backupFileIfExists(filePath: string): Promise<string | undefined> {
  try {
    await fs.access(filePath);
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const backupPath = `${filePath}.bak.${stamp}`;
    await fs.copyFile(filePath, backupPath);
    return backupPath;
  } catch {
    return undefined;
  }
}

async function applyJsonMcpConfig(
  agent: AgentId,
  filePath: string,
  spec: McpCommandSpec,
  dryRun: boolean
): Promise<SetupActionResult> {
  let existing: Record<string, unknown> = {};
  let fileExisted = false;

  try {
    const raw = await fs.readFile(filePath, "utf-8");
    existing = JSON.parse(raw) as Record<string, unknown>;
    fileExisted = true;
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
      throw new Error(`Failed to parse existing JSON config at ${filePath}: ${(err as Error).message}`);
    }
  }

  const mcpServers =
    existing.mcpServers && typeof existing.mcpServers === "object"
      ? { ...(existing.mcpServers as Record<string, unknown>) }
      : {};

  mcpServers["skill-search"] = {
    command: spec.command,
    args: spec.args
  };

  const nextContent = JSON.stringify({ ...existing, mcpServers }, null, 2) + "\n";

  if (dryRun) {
    return {
      agent,
      targetPath: filePath,
      action: fileExisted ? "would-update" : "would-create",
      preview: nextContent
    };
  }

  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const backupPath = fileExisted ? await backupFileIfExists(filePath) : undefined;
  await fs.writeFile(filePath, nextContent, "utf-8");

  return {
    agent,
    targetPath: filePath,
    action: fileExisted ? "updated" : "created",
    backupPath,
    preview: nextContent
  };
}

async function applyCodexTomlConfig(
  filePath: string,
  spec: McpCommandSpec,
  dryRun: boolean
): Promise<SetupActionResult> {
  let raw = "";
  let fileExisted = false;
  try {
    raw = await fs.readFile(filePath, "utf-8");
    fileExisted = true;
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
  }

  const block = renderAgentMcpSnippet("codex", spec);
  const sectionRe = /\[mcp_servers\.skill-search\][\s\S]*?(?=\n\[|$)/m;

  let nextContent: string;
  if (sectionRe.test(raw)) {
    nextContent = raw.replace(sectionRe, block);
  } else {
    const prefix = raw.trimEnd();
    nextContent = prefix ? `${prefix}\n\n${block}\n` : `${block}\n`;
  }

  if (dryRun) {
    return {
      agent: "codex",
      targetPath: filePath,
      action: fileExisted ? "would-update" : "would-create",
      preview: nextContent
    };
  }

  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const backupPath = fileExisted ? await backupFileIfExists(filePath) : undefined;
  await fs.writeFile(filePath, nextContent, "utf-8");

  return {
    agent: "codex",
    targetPath: filePath,
    action: fileExisted ? "updated" : "created",
    backupPath,
    preview: nextContent
  };
}

async function applyAntigravityPlugin(
  pluginDir: string,
  spec: McpCommandSpec,
  dryRun: boolean
): Promise<SetupActionResult> {
  const pluginJson = JSON.stringify(
    {
      name: "skill-search",
      displayName: "Skill Search",
      version: "0.1.0",
      description: "Unified local & remote Agent Skills search, trust audit, diff, and cross-agent sync."
    },
    null,
    2
  ) + "\n";

  const mcpConfigJson = renderAgentMcpSnippet("antigravity", spec) + "\n";
  let metaSkillMd = "";
  try {
    metaSkillMd = await fs.readFile(path.join(PACKAGE_ROOT, "plugin", "SKILL.md"), "utf-8");
  } catch {
    metaSkillMd = `---\nname: skill-search\ndescription: Search, audit, load, and sync Agent Skills across Claude Code, Codex, and Antigravity via the local skill-search MCP server.\n---\n\nUse the skill-search MCP tools (\`search_skills\`, \`audit_skill\`, \`get_skill\`, \`install_skill\`) whenever a task needs specialized workflows.\n`;
  }

  const preview = `# ${pluginDir}/plugin.json\n${pluginJson}\n# ${pluginDir}/mcp_config.json\n${mcpConfigJson}`;

  let existed = false;
  try {
    await fs.access(pluginDir);
    existed = true;
  } catch {
    existed = false;
  }

  if (dryRun) {
    return {
      agent: "antigravity",
      targetPath: pluginDir,
      action: existed ? "would-update" : "would-create",
      preview
    };
  }

  await fs.mkdir(path.join(pluginDir, "skills", "skill-search"), { recursive: true });
  await fs.writeFile(path.join(pluginDir, "plugin.json"), pluginJson, "utf-8");
  await fs.writeFile(path.join(pluginDir, "mcp_config.json"), mcpConfigJson, "utf-8");
  await fs.writeFile(path.join(pluginDir, "skills", "skill-search", "SKILL.md"), metaSkillMd, "utf-8");

  return {
    agent: "antigravity",
    targetPath: pluginDir,
    action: existed ? "updated" : "created",
    preview
  };
}

export async function applyAgentSetup(
  ctx: RuntimeContext,
  options: SetupApplyOptions
): Promise<SetupActionResult[]> {
  const spec = getMcpCommandSpec();
  const dryRun = Boolean(options.dryRun);
  const results: SetupActionResult[] = [];

  for (const agent of Array.from(new Set(options.agents))) {
    const paths = getAgentPaths(agent, ctx);
    if (agent === "codex") {
      results.push(await applyCodexTomlConfig(paths.mcpConfigPath, spec, dryRun));
    } else if (agent === "antigravity" && options.antigravityPlugin && paths.antigravityPluginDir) {
      results.push(await applyAntigravityPlugin(paths.antigravityPluginDir, spec, dryRun));
    } else {
      results.push(await applyJsonMcpConfig(agent, paths.mcpConfigPath, spec, dryRun));
    }
  }

  return results;
}
