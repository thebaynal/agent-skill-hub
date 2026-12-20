import { slugifySkillName } from "../agents.js";
import { categorizeSkill } from "../categories.js";
import { parseSkillMarkdown } from "../parser.js";
import type { GitHubDiscoveredRepo, LiveGitHubSearchResult, SkillRecord } from "../types.js";
import { createEmptyInstalls } from "./local.js";

interface GitHubRepoSearchItem {
  full_name: string;
  description: string | null;
  stargazers_count: number;
  html_url: string;
  default_branch?: string;
}

interface GitHubCodeSearchItem {
  path: string;
  repository: {
    full_name: string;
    description: string | null;
    html_url: string;
    default_branch?: string;
  };
}

interface GitHubTreeItem {
  path: string;
  type: "blob" | "tree";
}

interface CachedLiveSearch {
  expiresAt: number;
  result: LiveGitHubSearchResult;
}

const LIVE_CACHE = new Map<string, CachedLiveSearch>();
const LIVE_CACHE_TTL_MS = 10 * 60 * 1000;

function getGitHubToken(): string | undefined {
  return process.env.GITHUB_TOKEN || process.env.GH_TOKEN || undefined;
}

function buildHeaders(token?: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "skill-search/0.1.0"
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

function parseRateLimit(resp: Response): number | undefined {
  const val = resp.headers.get("x-ratelimit-remaining");
  if (!val) return undefined;
  const parsed = Number.parseInt(val, 10);
  return Number.isFinite(parsed) ? parsed : undefined;
}

async function fetchSkillFromRawPath(
  repo: string,
  branch: string,
  skillMdPath: string,
  siblingFiles: string[],
  stars?: number
): Promise<SkillRecord | null> {
  const [owner, repoName] = repo.split("/");
  if (!owner || !repoName) return null;

  const skillDir = skillMdPath === "SKILL.md" ? "" : skillMdPath.slice(0, -"/SKILL.md".length);
  const folderName = skillDir ? skillDir.split("/").pop() || repoName : repoName;
  const skillName = slugifySkillName(folderName);

  const rawUrl = `https://raw.githubusercontent.com/${owner}/${repoName}/${encodeURIComponent(branch)}/${skillMdPath}`;
  const resp = await fetch(rawUrl, { headers: { "User-Agent": "skill-search/0.1.0" } });
  if (!resp.ok) return null;
  const rawText = await resp.text();
  if (!rawText.trim()) return null;

  const parsed = parseSkillMarkdown(rawText, skillName, repo);
  const files = siblingFiles.length > 0 ? siblingFiles : ["SKILL.md"];
  const rawBaseUrl = skillDir
    ? `https://raw.githubusercontent.com/${owner}/${repoName}/${encodeURIComponent(branch)}/${skillDir}`
    : `https://raw.githubusercontent.com/${owner}/${repoName}/${encodeURIComponent(branch)}`;

  const uniqueSuffix = skillDir || skillName;

  return {
    id: `github:${repo}:${uniqueSuffix}`,
    name: skillName,
    description: parsed.frontmatter.description,
    sourceType: "github",
    sourceRef: repo,
    sourcePath: skillDir,
    defaultBranch: branch,
    rawBaseUrl,
    repoUrl: `https://github.com/${owner}/${repoName}`,
    stars,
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
    files,
    hasScripts: files.some((f) => f.startsWith("scripts/")),
    hasReferences: files.some((f) => f.startsWith("references/")),
    hasAssets: files.some((f) => f.startsWith("assets/")),
    installs: createEmptyInstalls(),
    syncStatus: "uninstalled",
    updatedAt: new Date().toISOString()
  };
}

async function probeRepoSkills(
  repoItem: GitHubRepoSearchItem,
  headers: Record<string, string>,
  maxSkillsPerRepo = 6
): Promise<{ skills: SkillRecord[]; totalInRepo: number }> {
  const branch = repoItem.default_branch || "HEAD";
  const treeResp = await fetch(
    `https://api.github.com/repos/${repoItem.full_name}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
    { headers }
  );
  if (!treeResp.ok) {
    // Fallback: directly probe root SKILL.md without consuming tree API
    const rootSkill = await fetchSkillFromRawPath(
      repoItem.full_name,
      branch,
      "SKILL.md",
      ["SKILL.md"],
      repoItem.stargazers_count
    );
    return { skills: rootSkill ? [rootSkill] : [], totalInRepo: rootSkill ? 1 : 0 };
  }

  const treeData = (await treeResp.json()) as { tree?: GitHubTreeItem[] };
  const blobs = (treeData.tree ?? []).filter((b) => b.type === "blob");
  const skillMdPaths = blobs
    .map((b) => b.path)
    .filter((p) => p === "SKILL.md" || p.endsWith("/SKILL.md"))
    .filter((p) => !p.startsWith("template/"));

  const selected = skillMdPaths.slice(0, maxSkillsPerRepo);
  const fetched = await Promise.all(
    selected.map(async (skillMdPath) => {
      const skillDir = skillMdPath === "SKILL.md" ? "" : skillMdPath.slice(0, -"/SKILL.md".length);
      const prefix = skillDir ? `${skillDir}/` : "";
      const siblingFiles = blobs
        .map((b) => b.path)
        .filter((p) => (prefix ? p.startsWith(prefix) : !p.includes("/")))
        .map((p) => (prefix ? p.slice(prefix.length) : p))
        .sort();
      return fetchSkillFromRawPath(
        repoItem.full_name,
        branch,
        skillMdPath,
        siblingFiles,
        repoItem.stargazers_count
      );
    })
  );

  return {
    skills: fetched.filter((s): s is SkillRecord => s !== null),
    totalInRepo: skillMdPaths.length
  };
}

export async function searchAllGitHubSkills(
  rawQuery: string,
  trackedRepos: string[],
  limit = 24
): Promise<LiveGitHubSearchResult> {
  const query = rawQuery.trim();
  const token = getGitHubToken();
  const authenticated = Boolean(token);
  const headers = buildHeaders(token);
  const trackedSet = new Set(trackedRepos.map((r) => r.toLowerCase()));

  const cacheKey = `${authenticated ? "auth" : "anon"}:${query.toLowerCase()}:${limit}`;
  const cached = LIVE_CACHE.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return {
      ...cached.result,
      repos: cached.result.repos.map((r) => ({
        ...r,
        tracked: trackedSet.has(r.repo.toLowerCase())
      }))
    };
  }

  const skillsById = new Map<string, SkillRecord>();
  const discoveredRepos: GitHubDiscoveredRepo[] = [];
  let rateLimitRemaining: number | undefined;
  let warning: string | undefined;

  // 1. Authenticated Global Code Search across ALL public SKILL.md files on GitHub
  if (authenticated && query) {
    const codeQuery = `filename:SKILL.md ${query}`;
    const codeResp = await fetch(
      `https://api.github.com/search/code?q=${encodeURIComponent(codeQuery)}&per_page=${Math.min(limit, 25)}`,
      { headers }
    );
    rateLimitRemaining = parseRateLimit(codeResp);

    if (codeResp.ok) {
      const codeData = (await codeResp.json()) as { items?: GitHubCodeSearchItem[] };
      const items = (codeData.items ?? []).slice(0, Math.min(limit, 20));
      const fetched = await Promise.all(
        items.map((item) =>
          fetchSkillFromRawPath(
            item.repository.full_name,
            item.repository.default_branch || "HEAD",
            item.path,
            ["SKILL.md"]
          )
        )
      );
      for (const s of fetched) {
        if (s) skillsById.set(s.id, s);
      }
    } else if (codeResp.status === 403 || codeResp.status === 429) {
      warning = "GitHub Code Search rate limit reached temporarily. Showing repository search results.";
    }
  }

  // 2. Global GitHub Repository Search (works even with ZERO auth!)
  const repoSearchQuery = query
    ? `${query} (SKILL.md OR agent-skills OR claude-skills OR codex-skills OR antigravity)`
    : `SKILL.md (agent-skills OR claude-skills OR anti-slop OR superpowers)`;

  const repoResp = await fetch(
    `https://api.github.com/search/repositories?q=${encodeURIComponent(repoSearchQuery)}&sort=stars&per_page=10`,
    { headers }
  );
  rateLimitRemaining = parseRateLimit(repoResp) ?? rateLimitRemaining;

  if (repoResp.ok) {
    const repoData = (await repoResp.json()) as { items?: GitHubRepoSearchItem[] };
    const repoItems = repoData.items ?? [];

    // Probe top 5 repos for live SKILL.md bundles (staying fast & friendly to unauthenticated limits)
    const maxProbe = authenticated ? 6 : 4;
    const probeResults = await Promise.all(
      repoItems.slice(0, maxProbe).map(async (item) => {
        try {
          return await probeRepoSkills(item, headers, 6);
        } catch {
          return { skills: [], totalInRepo: 0 };
        }
      })
    );

    repoItems.forEach((item, idx) => {
      const probed = probeResults[idx];
      discoveredRepos.push({
        repo: item.full_name,
        description: item.description || "GitHub agent skills repository",
        stars: item.stargazers_count,
        url: item.html_url,
        defaultBranch: item.default_branch || "main",
        tracked: trackedSet.has(item.full_name.toLowerCase()),
        ...(probed ? { skillCount: probed.totalInRepo } : {})
      });
      if (probed) {
        for (const s of probed.skills) {
          if (!skillsById.has(s.id)) {
            skillsById.set(s.id, s);
          }
        }
      }
    });
  } else if (repoResp.status === 403 || repoResp.status === 429) {
    warning =
      "GitHub unauthenticated API rate limit reached (60 req/hr). Set GITHUB_TOKEN in your environment for 5,000 req/hr and full file-level SKILL.md search across all of GitHub.";
  }

  if (!authenticated && !warning) {
    warning =
      "Searching GitHub repositories anonymously (top matching repos probed live). Set GITHUB_TOKEN for 5,000 req/hr + exact file-level SKILL.md search across every public GitHub repo.";
  }

  const result: LiveGitHubSearchResult = {
    query,
    mode: authenticated ? "code+repo" : "repo",
    authenticated,
    skills: Array.from(skillsById.values()).slice(0, limit),
    repos: discoveredRepos,
    rateLimitRemaining,
    warning
  };

  LIVE_CACHE.set(cacheKey, {
    expiresAt: Date.now() + LIVE_CACHE_TTL_MS,
    result
  });

  return result;
}
