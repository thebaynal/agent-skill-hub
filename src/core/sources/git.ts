import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { slugifySkillName } from "../agents.js";
import { categorizeSkill } from "../categories.js";
import { getGitReposDir, validateGitBranch, validateGitRepoUrl } from "../config.js";
import { parseSkillMarkdown } from "../parser.js";
import type { GitRepoSource, RuntimeContext, SkillRecord } from "../types.js";
import { createEmptyInstalls, listSkillFiles } from "./local.js";

const execFileAsync = promisify(execFile);
const SKIP_DIRS = new Set([".git", "node_modules", "dist", "build", ".next", "__pycache__"]);

function getRepoCheckoutDir(ctx: RuntimeContext, source: GitRepoSource): string {
  const hash = crypto.createHash("sha256").update(source.url).digest("hex").slice(0, 10);
  const safeName = slugifySkillName(source.name);
  return path.join(getGitReposDir(ctx), `${safeName}-${hash}`);
}

async function runGit(args: string[], cwd?: string, allowFileProtocol = false): Promise<string> {
  const { stdout } = await execFileAsync("git", ["-c", "core.symlinks=false", ...args], {
    cwd,
    timeout: 60_000,
    env: {
      ...process.env,
      GIT_TERMINAL_PROMPT: "0",
      GIT_ALLOW_PROTOCOL: allowFileProtocol ? "https:http:ssh:file" : "https:http:ssh"
    }
  });
  return stdout.trim();
}

async function findSkillDirsRecursive(rootDir: string, depth = 0): Promise<string[]> {
  if (depth > 6) return [];
  const results: string[] = [];
  let entries;
  try {
    entries = await fs.readdir(rootDir, { withFileTypes: true });
  } catch {
    return results;
  }

  const hasSkillMd = entries.some((e) => e.isFile() && e.name === "SKILL.md");
  if (hasSkillMd) {
    results.push(rootDir);
    return results;
  }

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (SKIP_DIRS.has(entry.name) || entry.name.startsWith(".")) continue;
    const nested = await findSkillDirsRecursive(path.join(rootDir, entry.name), depth + 1);
    results.push(...nested);
  }
  return results;
}

export async function syncAndIndexGitRepo(
  ctx: RuntimeContext,
  source: GitRepoSource
): Promise<SkillRecord[]> {
  const safeUrl = validateGitRepoUrl(source.url, { allowLocalPath: true });
  const isLocalAbsoluteRepo = path.isAbsolute(safeUrl);
  const safeBranch = source.branch?.trim() ? validateGitBranch(source.branch) : undefined;
  const safeSource: GitRepoSource = { ...source, url: safeUrl, branch: safeBranch };

  const reposRoot = getGitReposDir(ctx);
  await fs.mkdir(reposRoot, { recursive: true });
  const destDir = getRepoCheckoutDir(ctx, safeSource);

  let exists = false;
  try {
    await fs.access(path.join(destDir, ".git"));
    exists = true;
  } catch {
    exists = false;
  }

  if (!exists) {
    const cloneArgs = ["clone", "--depth", "1"];
    if (safeBranch) {
      cloneArgs.push("--branch", safeBranch);
    }
    cloneArgs.push("--", safeUrl, destDir);
    await runGit(cloneArgs, undefined, isLocalAbsoluteRepo);
  } else {
    const fetchArgs = ["fetch", "--depth", "1", "origin"];
    if (safeBranch) fetchArgs.push("--", safeBranch);
    await runGit(fetchArgs, destDir, isLocalAbsoluteRepo);
    await runGit(["reset", "--hard", "FETCH_HEAD"], destDir, isLocalAbsoluteRepo);
  }

  return indexGitCheckout(destDir, safeSource);
}

export async function indexExistingGitRepo(
  ctx: RuntimeContext,
  source: GitRepoSource
): Promise<SkillRecord[]> {
  const destDir = getRepoCheckoutDir(ctx, source);
  try {
    await fs.access(destDir);
  } catch {
    return [];
  }
  return indexGitCheckout(destDir, source);
}

async function indexGitCheckout(destDir: string, source: GitRepoSource): Promise<SkillRecord[]> {
  const skillDirs = await findSkillDirsRecursive(destDir);
  const nameCounts = new Map<string, number>();
  for (const dir of skillDirs) {
    const relDir = path.relative(destDir, dir).replace(/\\/g, "/");
    const folderName = path.basename(dir);
    if (folderName === "template" && relDir === "template") continue;
    const skillName = slugifySkillName(folderName);
    nameCounts.set(skillName, (nameCounts.get(skillName) ?? 0) + 1);
  }

  const now = new Date().toISOString();
  const records: SkillRecord[] = [];

  for (const dir of skillDirs) {
    const relDir = path.relative(destDir, dir).replace(/\\/g, "/");
    const folderName = path.basename(dir);
    if (folderName === "template" && relDir === "template") continue;

    let raw: string;
    try {
      raw = await fs.readFile(path.join(dir, "SKILL.md"), "utf-8");
    } catch {
      continue;
    }

    const skillName = slugifySkillName(folderName);
    const hasCollision = (nameCounts.get(skillName) ?? 0) > 1;
    const uniqueSuffix = hasCollision && relDir ? relDir : skillName;
    const parsed = parseSkillMarkdown(raw, skillName, source.name);
    const files = await listSkillFiles(dir);

    records.push({
      id: `git:${slugifySkillName(source.name)}:${uniqueSuffix}`,
      name: skillName,
      description: parsed.frontmatter.description,
      sourceType: "git",
      sourceRef: source.name,
      sourcePath: dir,
      defaultBranch: source.branch,
      frontmatter: { ...parsed.frontmatter, name: skillName },
      bodyExcerpt: parsed.bodyExcerpt,
      category: categorizeSkill({
        name: skillName,
        description: parsed.frontmatter.description,
        tags: parsed.tags,
        sourceRef: source.name,
        bodyExcerpt: parsed.bodyExcerpt
      }),
      tags: Array.from(new Set([...parsed.tags, "team", slugifySkillName(source.name)])).slice(0, 20),
      files,
      hasScripts: files.some((f) => f.startsWith("scripts/")),
      hasReferences: files.some((f) => f.startsWith("references/")),
      hasAssets: files.some((f) => f.startsWith("assets/")),
      installs: createEmptyInstalls(),
      syncStatus: "uninstalled",
      updatedAt: now
    });
  }

  return records;
}
