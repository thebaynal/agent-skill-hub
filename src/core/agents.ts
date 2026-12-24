import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { AgentId, RuntimeContext, SkillScope } from "./types.js";

export interface AgentPaths {
  agent: AgentId;
  label: string;
  globalSkillsDir: string;
  workspaceSkillsDir: string;
  extraGlobalReadOnlyGlobs: string[];
  extraWorkspaceReadOnlyDirs: string[];
  mcpConfigPath: string;
  antigravityPluginDir?: string;
}

export function createRuntimeContext(overrides?: Partial<RuntimeContext>): RuntimeContext {
  const homeDir = overrides?.homeDir ?? os.homedir();
  const cwd = overrides?.cwd ?? process.cwd();
  const dataDir = overrides?.dataDir ?? path.join(homeDir, ".skill-search");
  return { homeDir, cwd, dataDir };
}

export function getAgentPaths(agent: AgentId, ctx: RuntimeContext): AgentPaths {
  switch (agent) {
    case "claude":
      return {
        agent: "claude",
        label: "Claude Code",
        globalSkillsDir: path.join(ctx.homeDir, ".claude", "skills"),
        workspaceSkillsDir: path.join(ctx.cwd, ".claude", "skills"),
        extraGlobalReadOnlyGlobs: [],
        extraWorkspaceReadOnlyDirs: [],
        mcpConfigPath: path.join(ctx.homeDir, ".claude.json")
      };
    case "codex":
      return {
        agent: "codex",
        label: "OpenAI Codex",
        globalSkillsDir: path.join(ctx.homeDir, ".codex", "skills"),
        workspaceSkillsDir: path.join(ctx.cwd, ".codex", "skills"),
        extraGlobalReadOnlyGlobs: [],
        extraWorkspaceReadOnlyDirs: [path.join(ctx.cwd, ".agents", "skills")],
        mcpConfigPath: path.join(ctx.homeDir, ".codex", "config.toml")
      };
    case "antigravity":
      return {
        agent: "antigravity",
        label: "Google Antigravity",
        globalSkillsDir: path.join(ctx.homeDir, ".gemini", "config", "skills"),
        workspaceSkillsDir: path.join(ctx.cwd, ".agents", "skills"),
        extraGlobalReadOnlyGlobs: [path.join(ctx.homeDir, ".gemini", "config", "plugins")],
        extraWorkspaceReadOnlyDirs: [path.join(ctx.cwd, ".agent", "skills")],
        mcpConfigPath: path.join(ctx.homeDir, ".gemini", "config", "mcp_config.json"),
        antigravityPluginDir: path.join(ctx.homeDir, ".gemini", "config", "plugins", "skill-search")
      };
  }
}

export function getTargetSkillsDir(agent: AgentId, scope: SkillScope, ctx: RuntimeContext): string {
  const paths = getAgentPaths(agent, ctx);
  return scope === "global" ? paths.globalSkillsDir : paths.workspaceSkillsDir;
}

const SKILL_NAME_RE = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;

export function isValidSkillName(name: string): boolean {
  return SKILL_NAME_RE.test(name);
}

export function validateSkillName(name: string): string {
  const trimmed = name.trim();
  if (!isValidSkillName(trimmed)) {
    throw new Error(
      `Invalid skill name "${name}". Must be 1-64 lowercase alphanumeric characters or hyphens, not starting or ending with a hyphen.`
    );
  }
  return trimmed;
}

export function slugifySkillName(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 64)
    .replace(/-$/, "");
  return cleaned || "unnamed-skill";
}

export function assertSafeSubpath(rootDir: string, relativePath: string): string {
  if (!relativePath || relativePath.includes("\0")) {
    throw new Error(`Invalid relative path: "${relativePath}"`);
  }
  const normalized = relativePath.replace(/\\/g, "/");
  if (path.isAbsolute(normalized) || normalized.startsWith("/")) {
    throw new Error(`Absolute paths are not allowed: "${relativePath}"`);
  }
  const resolvedRoot = path.resolve(rootDir);
  const resolvedTarget = path.resolve(resolvedRoot, normalized);
  if (resolvedTarget !== resolvedRoot && !resolvedTarget.startsWith(resolvedRoot + path.sep)) {
    throw new Error(`Path traversal detected: "${relativePath}" escapes "${rootDir}"`);
  }
  return resolvedTarget;
}

/**
 * Verifies lexical containment AND walks every existing path component from rootDir
 * to target via lstat/realpath, rejecting symbolic links and canonical escapes.
 */
export async function assertRealSubpath(
  rootDir: string,
  relativePath: string,
  options?: { allowMissing?: boolean }
): Promise<string> {
  const resolvedTarget = assertSafeSubpath(rootDir, relativePath);
  const resolvedRoot = path.resolve(rootDir);
  const allowMissing = options?.allowMissing === true;

  let realRoot: string;
  try {
    const rootLstat = await fs.lstat(resolvedRoot);
    if (rootLstat.isSymbolicLink()) {
      throw new Error(`Symbolic link root directory is not allowed: "${rootDir}"`);
    }
    realRoot = await fs.realpath(resolvedRoot);
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT" && allowMissing) {
      return resolvedTarget;
    }
    throw err;
  }

  const relFromRoot = path.relative(resolvedRoot, resolvedTarget);
  if (!relFromRoot || relFromRoot === ".") {
    return realRoot;
  }

  const segments = relFromRoot.split(path.sep).filter(Boolean);
  let current = resolvedRoot;
  let lastExisting = resolvedRoot;

  for (const seg of segments) {
    current = path.join(current, seg);
    try {
      const st = await fs.lstat(current);
      if (st.isSymbolicLink()) {
        throw new Error(`Symlink traversal detected: "${relativePath}" contains a symbolic link at "${seg}"`);
      }
      lastExisting = current;
    } catch (err: unknown) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT" && allowMissing) {
        break;
      }
      throw err;
    }
  }

  const realExisting = await fs.realpath(lastExisting);
  if (realExisting !== realRoot && !realExisting.startsWith(realRoot + path.sep)) {
    throw new Error(`Canonical path traversal detected: "${relativePath}" escapes "${rootDir}"`);
  }

  return resolvedTarget;
}
