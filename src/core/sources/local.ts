import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { getAgentPaths, slugifySkillName } from "../agents.js";
import { categorizeSkill } from "../categories.js";
import { parseSkillMarkdown } from "../parser.js";
import {
  ALL_AGENTS,
  type AgentId,
  type AgentInstallState,
  type RuntimeContext,
  type SkillRecord,
  type SkillScope,
  type SyncStatus
} from "../types.js";

const IGNORED_DIRS = new Set([".git", "node_modules", "__pycache__", ".venv", "dist"]);
const IGNORED_FILES = new Set([".DS_Store", "Thumbs.db"]);

export function createEmptyInstalls(): SkillRecord["installs"] {
  const emptyScope = (): Record<AgentId, AgentInstallState> => ({
    claude: { installed: false },
    codex: { installed: false },
    antigravity: { installed: false }
  });
  return {
    global: emptyScope(),
    workspace: emptyScope()
  };
}

export function computeSyncStatus(installs: SkillRecord["installs"]): SyncStatus {
  const checkScope = (scopeMap: Record<AgentId, AgentInstallState>): { count: number; hashes: Set<string> } => {
    let count = 0;
    const hashes = new Set<string>();
    for (const agent of ALL_AGENTS) {
      const st = scopeMap[agent];
      if (st.installed) {
        count++;
        if (st.contentHash) hashes.add(st.contentHash);
      }
    }
    return { count, hashes };
  };

  const g = checkScope(installs.global);
  const w = checkScope(installs.workspace);

  if (g.count === 0 && w.count === 0) return "uninstalled";
  if ((g.count >= 2 && g.hashes.size > 1) || (w.count >= 2 && w.hashes.size > 1)) {
    return "diverged";
  }

  // If installed across multiple agents in combined global+workspace, check hashes too
  const allHashes = new Set<string>([...g.hashes, ...w.hashes]);
  const installedAgents = new Set<AgentId>();
  for (const agent of ALL_AGENTS) {
    if (installs.global[agent].installed || installs.workspace[agent].installed) {
      installedAgents.add(agent);
    }
  }
  if (installedAgents.size <= 1) return "single-agent";
  return allHashes.size > 1 ? "diverged" : "synced";
}

/** Folders left out, such as "node_modules/", are added to `skipped`. `.git` is not reported. */
export async function listSkillFiles(skillDir: string, baseDir = skillDir, skipped: string[] = []): Promise<string[]> {
  const results: string[] = [];
  const skip = (name: string) => {
    if (name !== ".git") skipped.push(`${path.relative(baseDir, path.join(skillDir, name)).replace(/\\/g, "/")}/`);
  };
  let entries;
  try {
    entries = await fs.readdir(skillDir, { withFileTypes: true });
  } catch {
    return results;
  }

  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (IGNORED_DIRS.has(entry.name)) {
        skip(entry.name);
        continue;
      }
      const sub = await listSkillFiles(path.join(skillDir, entry.name), baseDir, skipped);
      results.push(...sub);
    } else if (entry.isFile() || entry.isSymbolicLink()) {
      if (IGNORED_FILES.has(entry.name)) continue;
      const fullPath = path.join(skillDir, entry.name);
      try {
        const stat = await fs.stat(fullPath);
        if (stat.isFile()) {
          results.push(path.relative(baseDir, fullPath).replace(/\\/g, "/"));
        } else if (IGNORED_DIRS.has(entry.name)) {
          skip(entry.name);
        } else if (stat.isDirectory()) {
          const sub = await listSkillFiles(fullPath, baseDir, skipped);
          results.push(...sub);
        }
      } catch {
        // skip broken symlink
      }
    }
  }

  return results.sort();
}

export async function hashSkillDirectory(skillDir: string, files?: string[]): Promise<string> {
  const fileList = files ?? (await listSkillFiles(skillDir));
  const hash = crypto.createHash("sha256");
  for (const rel of fileList) {
    hash.update(`FILE:${rel}\n`);
    try {
      const buf = await fs.readFile(path.join(skillDir, rel));
      if (rel.endsWith(".md") || rel.endsWith(".txt") || rel.endsWith(".json")) {
        hash.update(buf.toString("utf-8").replace(/\r\n/g, "\n"));
      } else {
        hash.update(buf);
      }
      hash.update("\n");
    } catch {
      // ignore unreadable file
    }
  }
  return hash.digest("hex").slice(0, 16);
}

interface DiscoveredLocalSkill {
  agent: AgentId;
  scope: SkillScope;
  skillDir: string;
  folderName: string;
  readOnly: boolean;
  sourceLabel?: string;
}

async function scanSkillsRoot(
  rootDir: string,
  agent: AgentId,
  scope: SkillScope,
  readOnly: boolean,
  sourceLabel?: string
): Promise<DiscoveredLocalSkill[]> {
  const found: DiscoveredLocalSkill[] = [];
  let entries;
  try {
    entries = await fs.readdir(rootDir, { withFileTypes: true });
  } catch {
    return found;
  }

  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue;
    const candidateDir = path.join(rootDir, entry.name);
    let isDir = entry.isDirectory();
    if (!isDir && entry.isSymbolicLink()) {
      try {
        isDir = (await fs.stat(candidateDir)).isDirectory();
      } catch {
        continue;
      }
    }
    if (!isDir) continue;
    const skillMdPath = path.join(candidateDir, "SKILL.md");
    try {
      await fs.access(skillMdPath);
      found.push({
        agent,
        scope,
        skillDir: candidateDir,
        folderName: entry.name,
        readOnly,
        sourceLabel
      });
    } catch {
      // not a skill directory
    }
  }

  return found;
}

async function scanAntigravityPluginSkills(pluginsRoot: string): Promise<DiscoveredLocalSkill[]> {
  const found: DiscoveredLocalSkill[] = [];
  let plugins;
  try {
    plugins = await fs.readdir(pluginsRoot, { withFileTypes: true });
  } catch {
    return found;
  }

  for (const pluginEntry of plugins) {
    if (!pluginEntry.isDirectory() && !pluginEntry.isSymbolicLink()) continue;
    const pluginSkillsDir = path.join(pluginsRoot, pluginEntry.name, "skills");
    const items = await scanSkillsRoot(
      pluginSkillsDir,
      "antigravity",
      "global",
      true,
      `plugin:${pluginEntry.name}`
    );
    found.push(...items);
  }
  return found;
}

export async function scanLocalSkills(ctx: RuntimeContext): Promise<SkillRecord[]> {
  const discovered: DiscoveredLocalSkill[] = [];

  for (const agent of ALL_AGENTS) {
    const paths = getAgentPaths(agent, ctx);
    discovered.push(...(await scanSkillsRoot(paths.globalSkillsDir, agent, "global", false)));
    discovered.push(...(await scanSkillsRoot(paths.workspaceSkillsDir, agent, "workspace", false)));

    for (const extraWs of paths.extraWorkspaceReadOnlyDirs) {
      discovered.push(...(await scanSkillsRoot(extraWs, agent, "workspace", true, "shared-workspace")));
    }

    for (const pluginsRoot of paths.extraGlobalReadOnlyGlobs) {
      discovered.push(...(await scanAntigravityPluginSkills(pluginsRoot)));
    }
  }

  // Group by skill name so Claude, Codex, and Antigravity copies appear unified
  const byName = new Map<string, SkillRecord>();

  for (const item of discovered) {
    const skillMdPath = path.join(item.skillDir, "SKILL.md");
    let raw: string;
    let mtimeIso = new Date().toISOString();
    try {
      raw = await fs.readFile(skillMdPath, "utf-8");
      const stat = await fs.stat(skillMdPath);
      mtimeIso = stat.mtime.toISOString();
    } catch {
      continue;
    }

    const fallbackName = slugifySkillName(item.folderName);
    const parsed = parseSkillMarkdown(raw, fallbackName);
    const name = fallbackName;
    const files = await listSkillFiles(item.skillDir);
    const contentHash = await hashSkillDirectory(item.skillDir, files);

    let record = byName.get(name);
    if (!record) {
      record = {
        id: `local:${name}`,
        name,
        description: parsed.frontmatter.description,
        sourceType: "local",
        sourceRef: item.skillDir,
        sourcePath: item.skillDir,
        frontmatter: { ...parsed.frontmatter, name },
        bodyExcerpt: parsed.bodyExcerpt,
        category: categorizeSkill({
          name,
          description: parsed.frontmatter.description,
          tags: parsed.tags,
          sourceRef: item.skillDir,
          bodyExcerpt: parsed.bodyExcerpt,
          frontmatterCategory:
            typeof parsed.frontmatter.metadata?.category === "string"
              ? parsed.frontmatter.metadata.category
              : undefined
        }),
        tags: parsed.tags,
        files,
        hasScripts: files.some((f) => f.startsWith("scripts/")),
        hasReferences: files.some((f) => f.startsWith("references/")),
        hasAssets: files.some((f) => f.startsWith("assets/")),
        installs: createEmptyInstalls(),
        syncStatus: "single-agent",
        updatedAt: mtimeIso
      };
      byName.set(name, record);
    } else if (!item.readOnly && record.installs[item.scope][item.agent].readOnly) {
      // Prefer writable copy as primary sourceRef
      record.sourceRef = item.skillDir;
      record.sourcePath = item.skillDir;
    }

    const existingState = record.installs[item.scope][item.agent];
    if (!existingState.installed || (existingState.readOnly && !item.readOnly)) {
      record.installs[item.scope][item.agent] = {
        installed: true,
        path: item.skillDir,
        contentHash,
        readOnly: item.readOnly,
        ...(item.sourceLabel ? { sourceLabel: item.sourceLabel } : {})
      };
    }

    // Merge tags & files union
    const tagSet = new Set([...record.tags, ...parsed.tags]);
    record.tags = Array.from(tagSet).slice(0, 20);
    if (mtimeIso > record.updatedAt) {
      record.updatedAt = mtimeIso;
    }
  }

  for (const record of byName.values()) {
    record.syncStatus = computeSyncStatus(record.installs);
  }

  return Array.from(byName.values()).sort((a, b) => a.name.localeCompare(b.name));
}
