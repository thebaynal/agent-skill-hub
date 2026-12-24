import fs from "node:fs/promises";
import path from "node:path";
import { assertRealSubpath, assertSafeSubpath, getTargetSkillsDir, validateSkillName } from "./agents.js";
import { auditSkillBundle, type SkillFileBundle } from "./audit.js";
import { ensureValidFrontmatter, validateSkillMarkdown } from "./parser.js";
import { listSkillFiles } from "./sources/local.js";
import {
  ALL_AGENTS,
  type AgentId,
  type AuditReport,
  type RuntimeContext,
  type SkillRecord,
  type SkillScope
} from "./types.js";

const MAX_REMOTE_FILE_COUNT = 100;
const MAX_FILE_BYTES = 2 * 1024 * 1024;

export interface InstallOptions {
  targets: AgentId[];
  scope: SkillScope;
  acknowledgeRisk?: boolean;
  overwrite?: boolean;
}

export interface InstallResult {
  installed: boolean;
  blockedByAudit?: boolean;
  skillName: string;
  targets: Array<{ agent: AgentId; path: string }>;
  audit: AuditReport;
}

export interface SyncResult {
  skillName: string;
  from: AgentId;
  targets: Array<{ agent: AgentId; path: string }>;
}

function resolveLocalSourceDir(skill: SkillRecord): string | undefined {
  if (skill.sourceType === "local" || skill.sourceType === "git") {
    return skill.sourcePath || skill.sourceRef;
  }
  return undefined;
}

export async function loadSkillFileBuffer(
  skill: SkillRecord,
  relativePath: string
): Promise<Buffer> {
  const safeRel = relativePath.replace(/\\/g, "/").replace(/^\/+/, "");
  if (safeRel.includes("..") || safeRel.includes("\0")) {
    throw new Error(`Unsafe relative path "${relativePath}"`);
  }

  const localDir = resolveLocalSourceDir(skill);
  if (localDir) {
    const absPath = await assertRealSubpath(localDir, safeRel);
    const stat = await fs.lstat(absPath);
    if (stat.isSymbolicLink() || !stat.isFile()) {
      throw new Error(`Refusing to read non-regular or symlinked file "${safeRel}".`);
    }
    if (stat.size > MAX_FILE_BYTES) {
      throw new Error(`File "${safeRel}" exceeds maximum allowed size (${MAX_FILE_BYTES} bytes).`);
    }
    return fs.readFile(absPath);
  }

  if (skill.rawBaseUrl) {
    const encodedRel = safeRel
      .split("/")
      .map((seg) => encodeURIComponent(seg))
      .join("/");
    const url = `${skill.rawBaseUrl.replace(/\/+$/, "")}/${encodedRel}`;
    const resp = await fetch(url, {
      headers: { "User-Agent": "skill-search/0.1.0" }
    });
    if (!resp.ok) {
      throw new Error(`Failed to fetch "${safeRel}" from ${url} (${resp.status})`);
    }
    const arr = await resp.arrayBuffer();
    if (arr.byteLength > MAX_FILE_BYTES) {
      throw new Error(`Remote file "${safeRel}" exceeds maximum allowed size.`);
    }
    return Buffer.from(arr);
  }

  throw new Error(`Skill "${skill.id}" has no readable local directory or remote rawBaseUrl.`);
}

export async function loadSkillBundle(skill: SkillRecord): Promise<SkillFileBundle> {
  const localDir = resolveLocalSourceDir(skill);
  const fileList = localDir ? await listSkillFiles(localDir) : skill.files;
  const boundedFiles = (fileList.length > 0 ? fileList : ["SKILL.md"]).slice(0, MAX_REMOTE_FILE_COUNT);

  const files = new Map<string, Buffer>();
  for (const rel of boundedFiles) {
    try {
      const buf = await loadSkillFileBuffer(skill, rel);
      files.set(rel, buf);
    } catch (err) {
      if (rel === "SKILL.md") throw err;
      // skip optional unreadable file
    }
  }

  return {
    skillId: skill.id,
    skillName: skill.name,
    files
  };
}

export async function auditSkill(skill: SkillRecord): Promise<AuditReport> {
  const bundle = await loadSkillBundle(skill);
  return auditSkillBundle(bundle);
}

/** Compares real paths, because a linked parent folder or different letter case can hide a match. */
async function isSameFolder(existingDir: string, otherDir: string): Promise<boolean> {
  const otherReal = await fs.realpath(otherDir).catch(() => undefined);
  return (await fs.realpath(existingDir)) === otherReal;
}

export async function installSkill(
  ctx: RuntimeContext,
  skill: SkillRecord,
  options: InstallOptions
): Promise<InstallResult> {
  const skillName = validateSkillName(skill.name);
  const targets = Array.from(new Set(options.targets));
  if (targets.length === 0) {
    throw new Error("At least one target agent (claude, codex, antigravity) is required.");
  }

  const bundle = await loadSkillBundle(skill);
  const audit = auditSkillBundle(bundle);

  const isRemote = skill.sourceType !== "local";
  if (isRemote && audit.riskLevel === "high" && !options.acknowledgeRisk) {
    return {
      installed: false,
      blockedByAudit: true,
      skillName,
      targets: [],
      audit
    };
  }

  const skillMdBuf = bundle.files.get("SKILL.md");
  if (!skillMdBuf) {
    throw new Error(`Skill "${skill.id}" is missing required SKILL.md.`);
  }
  const normalizedSkillMd = ensureValidFrontmatter(skillMdBuf.toString("utf-8"), skillName);

  const sourceDir = resolveLocalSourceDir(skill);
  const installedTargets: Array<{ agent: AgentId; path: string }> = [];

  for (const agent of targets) {
    const rootDir = getTargetSkillsDir(agent, options.scope, ctx);
    const destDir = await assertRealSubpath(rootDir, skillName, { allowMissing: true });

    // Replacing a skill with itself would delete every file the bundle leaves out
    if (sourceDir && (await isSameFolder(sourceDir, destDir))) {
      installedTargets.push({ agent, path: destDir });
      continue;
    }

    if (options.overwrite !== false) {
      await fs.rm(destDir, { recursive: true, force: true });
    }
    await fs.mkdir(destDir, { recursive: true });

    for (const [relPath, buf] of bundle.files.entries()) {
      const outPath = await assertRealSubpath(destDir, relPath, { allowMissing: true });
      await fs.mkdir(path.dirname(outPath), { recursive: true });
      if (relPath === "SKILL.md") {
        await fs.writeFile(outPath, normalizedSkillMd, "utf-8");
      } else {
        await fs.writeFile(outPath, buf);
        if (relPath.startsWith("scripts/") && (relPath.endsWith(".sh") || relPath.endsWith(".py"))) {
          await fs.chmod(outPath, 0o755).catch(() => {});
        }
      }
    }

    installedTargets.push({ agent, path: destDir });
  }

  return {
    installed: true,
    skillName,
    targets: installedTargets,
    audit
  };
}

export async function uninstallSkill(
  ctx: RuntimeContext,
  skillName: string,
  targets: AgentId[],
  scope: SkillScope
): Promise<Array<{ agent: AgentId; removed: boolean; path: string }>> {
  const safeName = validateSkillName(skillName);
  const results: Array<{ agent: AgentId; removed: boolean; path: string }> = [];

  for (const agent of Array.from(new Set(targets))) {
    const rootDir = getTargetSkillsDir(agent, scope, ctx);
    const targetDir = assertSafeSubpath(rootDir, safeName);
    let existed = false;
    try {
      await fs.access(targetDir);
      existed = true;
    } catch {
      existed = false;
    }
    if (existed) {
      await fs.rm(targetDir, { recursive: true, force: true });
    }
    results.push({ agent, removed: existed, path: targetDir });
  }

  return results;
}

export async function saveSkillMarkdown(
  ctx: RuntimeContext,
  skillName: string,
  content: string,
  targets: AgentId[],
  scope: SkillScope
): Promise<{
  savedTo: Array<{ agent: AgentId; path: string }>;
  validation: ReturnType<typeof validateSkillMarkdown>;
}> {
  const safeName = validateSkillName(skillName);
  const validation = validateSkillMarkdown(content, safeName);
  if (!validation.valid) {
    throw new Error(`Invalid SKILL.md: ${validation.errors.join(" ")}`);
  }

  const savedTo: Array<{ agent: AgentId; path: string }> = [];
  for (const agent of Array.from(new Set(targets))) {
    const rootDir = getTargetSkillsDir(agent, scope, ctx);
    const destDir = await assertRealSubpath(rootDir, safeName, { allowMissing: true });
    await fs.mkdir(destDir, { recursive: true });
    const skillMdPath = await assertRealSubpath(destDir, "SKILL.md", { allowMissing: true });
    await fs.writeFile(skillMdPath, content.endsWith("\n") ? content : `${content}\n`, "utf-8");
    savedTo.push({ agent, path: skillMdPath });
  }

  return { savedTo, validation };
}

export async function syncSkillFromAgent(
  ctx: RuntimeContext,
  skillName: string,
  fromAgent: AgentId,
  toAgents: AgentId[],
  scope: SkillScope
): Promise<SyncResult> {
  const safeName = validateSkillName(skillName);
  const srcRoot = getTargetSkillsDir(fromAgent, scope, ctx);
  const srcDir = await assertRealSubpath(srcRoot, safeName);
  const files = await listSkillFiles(srcDir);
  if (!files.includes("SKILL.md")) {
    throw new Error(`Skill "${safeName}" is not installed in ${fromAgent} (${scope} scope).`);
  }

  const destinations = Array.from(new Set(toAgents.filter((a) => a !== fromAgent)));
  if (destinations.length === 0) {
    throw new Error("Specify at least one destination agent different from the source agent.");
  }

  const fileMap = new Map<string, Buffer>();
  for (const rel of files) {
    const srcFile = await assertRealSubpath(srcDir, rel);
    const st = await fs.lstat(srcFile);
    if (st.isSymbolicLink() || !st.isFile() || st.size > MAX_FILE_BYTES) continue;
    fileMap.set(rel, await fs.readFile(srcFile));
  }

  const normalizedSkillMd = ensureValidFrontmatter(
    fileMap.get("SKILL.md")!.toString("utf-8"),
    safeName
  );

  const targets: Array<{ agent: AgentId; path: string }> = [];
  for (const destAgent of destinations) {
    const destRoot = getTargetSkillsDir(destAgent, scope, ctx);
    const destDir = await assertRealSubpath(destRoot, safeName, { allowMissing: true });
    if (await isSameFolder(srcDir, destDir)) {
      targets.push({ agent: destAgent, path: destDir });
      continue;
    }
    await fs.rm(destDir, { recursive: true, force: true });
    await fs.mkdir(destDir, { recursive: true });

    for (const [rel, buf] of fileMap.entries()) {
      const outPath = await assertRealSubpath(destDir, rel, { allowMissing: true });
      await fs.mkdir(path.dirname(outPath), { recursive: true });
      if (rel === "SKILL.md") {
        await fs.writeFile(outPath, normalizedSkillMd, "utf-8");
      } else {
        await fs.writeFile(outPath, buf);
      }
    }
    targets.push({ agent: destAgent, path: destDir });
  }

  return { skillName: safeName, from: fromAgent, targets };
}
