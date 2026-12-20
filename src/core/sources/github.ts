import { slugifySkillName } from "../agents.js";
import { categorizeSkill } from "../categories.js";
import { parseSkillMarkdown } from "../parser.js";
import type { SkillRecord } from "../types.js";
import { createEmptyInstalls } from "./local.js";

interface GitHubTreeItem {
  path: string;
  type: "blob" | "tree";
}

interface GitHubTreeResponse {
  tree: GitHubTreeItem[];
  truncated?: boolean;
}

interface GitHubRepoResponse {
  default_branch?: string;
}

export interface GitHubFetchResult {
  skills: SkillRecord[];
  etag?: string;
  notModified?: boolean;
}

function getAuthHeaders(etag?: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "skill-search/0.1.0"
  };
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (etag) {
    headers["If-None-Match"] = etag;
  }
  return headers;
}

async function runWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let idx = 0;

  async function next(): Promise<void> {
    while (idx < items.length) {
      const current = idx++;
      results[current] = await worker(items[current]);
    }
  }

  const runners = Array.from({ length: Math.min(limit, items.length) }, () => next());
  await Promise.all(runners);
  return results;
}

export async function fetchGitHubRepoSkills(
  repo: string,
  previousEtag?: string
): Promise<GitHubFetchResult> {
  const [owner, repoName] = repo.split("/");
  if (!owner || !repoName) {
    throw new Error(`Invalid GitHub repo "${repo}"`);
  }

  // Use GitHub HEAD tree endpoint directly (1 API call instead of 2)
  let defaultBranch = "HEAD";
  let treeResp = await fetch(
    `https://api.github.com/repos/${owner}/${repoName}/git/trees/HEAD?recursive=1`,
    { headers: getAuthHeaders(previousEtag) }
  );

  if (treeResp.status === 404) {
    // Fallback to querying default_branch explicitly
    const repoResp = await fetch(`https://api.github.com/repos/${owner}/${repoName}`, {
      headers: getAuthHeaders()
    });
    if (repoResp.ok) {
      const repoData = (await repoResp.json()) as GitHubRepoResponse;
      if (repoData.default_branch) defaultBranch = repoData.default_branch;
    } else {
      defaultBranch = "main";
    }
    treeResp = await fetch(
      `https://api.github.com/repos/${owner}/${repoName}/git/trees/${encodeURIComponent(defaultBranch)}?recursive=1`,
      { headers: getAuthHeaders(previousEtag) }
    );
  }

  if (treeResp.status === 304) {
    return { skills: [], etag: previousEtag, notModified: true };
  }

  if (!treeResp.ok) {
    throw new Error(`GitHub API error (${treeResp.status}) for ${repo}: ${treeResp.statusText}`);
  }

  const etag = treeResp.headers.get("etag") ?? undefined;
  const treeData = (await treeResp.json()) as GitHubTreeResponse;
  const blobs = (treeData.tree ?? []).filter((item) => item.type === "blob");

  // Discover every directory containing a SKILL.md
  const skillMdPaths = blobs
    .map((b) => b.path)
    .filter((p) => p === "SKILL.md" || p.endsWith("/SKILL.md"))
    .filter((p) => !p.startsWith("template/"));

  const nameCounts = new Map<string, number>();
  for (const skillMdPath of skillMdPaths) {
    const skillDir = skillMdPath === "SKILL.md" ? "" : skillMdPath.slice(0, -"/SKILL.md".length);
    const folderName = skillDir ? skillDir.split("/").pop() || repoName : repoName;
    const skillName = slugifySkillName(folderName);
    nameCounts.set(skillName, (nameCounts.get(skillName) ?? 0) + 1);
  }

  const now = new Date().toISOString();

  const maybeRecords = await runWithConcurrency(skillMdPaths, 8, async (skillMdPath): Promise<SkillRecord | null> => {
    const skillDir = skillMdPath === "SKILL.md" ? "" : skillMdPath.slice(0, -"/SKILL.md".length);
    const folderName = skillDir ? skillDir.split("/").pop() || repoName : repoName;
    const skillName = slugifySkillName(folderName);
    const hasCollision = (nameCounts.get(skillName) ?? 0) > 1;
    const uniqueSuffix = hasCollision && skillDir ? skillDir : skillName;

    const prefix = skillDir ? `${skillDir}/` : "";
    const files = blobs
      .map((b) => b.path)
      .filter((p) => (prefix ? p.startsWith(prefix) : !p.includes("/")))
      .map((p) => (prefix ? p.slice(prefix.length) : p))
      .sort();

    const rawUrl = `https://raw.githubusercontent.com/${owner}/${repoName}/${encodeURIComponent(defaultBranch)}/${skillMdPath}`;
    const rawResp = await fetch(rawUrl, {
      headers: { "User-Agent": "skill-search/0.1.0" }
    });
    if (!rawResp.ok) return null;
    const rawText = await rawResp.text();

    const parsed = parseSkillMarkdown(rawText, skillName, repo);
    const rawBaseUrl = skillDir
      ? `https://raw.githubusercontent.com/${owner}/${repoName}/${encodeURIComponent(defaultBranch)}/${skillDir}`
      : `https://raw.githubusercontent.com/${owner}/${repoName}/${encodeURIComponent(defaultBranch)}`;

    return {
      id: `github:${repo}:${uniqueSuffix}`,
      name: skillName,
      description: parsed.frontmatter.description,
      sourceType: "github",
      sourceRef: repo,
      sourcePath: skillDir,
      defaultBranch,
      rawBaseUrl,
      frontmatter: { ...parsed.frontmatter, name: skillName },
      bodyExcerpt: parsed.bodyExcerpt,
      category: categorizeSkill({
        name: skillName,
        description: parsed.frontmatter.description,
        tags: parsed.tags,
        sourceRef: repo,
        bodyExcerpt: parsed.bodyExcerpt
      }),
      tags: parsed.tags,
      repoUrl: `https://github.com/${owner}/${repoName}`,
      files,
      hasScripts: files.some((f) => f.startsWith("scripts/")),
      hasReferences: files.some((f) => f.startsWith("references/")),
      hasAssets: files.some((f) => f.startsWith("assets/")),
      installs: createEmptyInstalls(),
      syncStatus: "uninstalled",
      updatedAt: now
    };
  });

  const skills = maybeRecords.filter((r): r is SkillRecord => r !== null);
  return { skills, etag };
}
