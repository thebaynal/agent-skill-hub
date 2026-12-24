import fs from "node:fs/promises";
import path from "node:path";
import type { AppConfig, CacheFile, GitRepoSource, RegistrySource, RuntimeContext } from "./types.js";

export const LEGACY_DEFAULT_REPOS = [
  "anthropics/skills",
  "openai/skills",
  "vercel-labs/agent-skills"
];

export const DEFAULT_CONFIG: AppConfig = {
  githubRepos: [
    "anthropics/skills",
    "openai/skills",
    "vercel-labs/agent-skills",
    "obra/superpowers",
    "addyosmani/agent-skills",
    "miqdadbadjuber/anti-slop",
    "blader/humanizer",
    "erkamyaman/unslop-anything",
    "GoogleChrome/modern-web-guidance"
  ],
  gitRepos: [],
  registries: [],
  cacheTtlMinutes: 60
};

export interface RecommendedRepoPack {
  repo: string;
  label: string;
  category: string;
  description: string;
}

export const RECOMMENDED_REPO_PACKS: RecommendedRepoPack[] = [
  {
    repo: "miqdadbadjuber/anti-slop",
    label: "Anti-Slop Rulebook",
    category: "Anti-AI Slop",
    description: "Mandatory PASS/FAIL anti-slop filter for UI design, copywriting, and clean code."
  },
  {
    repo: "blader/humanizer",
    label: "Humanizer",
    category: "Anti-AI Slop",
    description: "Strips AI writing tells and robotic prose based on Wikipedia's Signs of AI Writing."
  },
  {
    repo: "erkamyaman/unslop-anything",
    label: "Unslop Anything",
    category: "Anti-AI Slop",
    description: "Finds and removes generic AI UI/UX tropes across web and mobile apps."
  },
  {
    repo: "kjmagnan1s/anti-slop",
    label: "Prose Anti-Slop",
    category: "Anti-AI Slop",
    description: "Consolidated stop-slop and voice-preserving writing guardrails."
  },
  {
    repo: "obra/superpowers",
    label: "Superpowers Dev Workflows",
    category: "Core Development",
    description: "Disciplined planning, TDD, systematic debugging, verification, and code review skills."
  },
  {
    repo: "addyosmani/agent-skills",
    label: "Addy Osmani Agent Skills",
    category: "Core Development",
    description: "Production engineering workflows: Define, Plan, Build, Verify, Review, Ship."
  },
  {
    repo: "GoogleChrome/modern-web-guidance",
    label: "Chrome Modern Web Guidance",
    category: "Frontend & UI",
    description: "Official Chrome team standards for modern web APIs and performance."
  },
  {
    repo: "MengTo/Skills",
    label: "MengTo Design & No-Slop Pack (300+)",
    category: "Frontend & UI",
    description: "300+ curated UI, design system, and no-ai-design-slop skills."
  },
  {
    repo: "rmyndharis/antigravity-skills",
    label: "Antigravity Curated Vault (300+)",
    category: "AI & Agents",
    description: "300+ agent engineering workflows tuned for Antigravity, Claude, and Codex."
  },
  {
    repo: "sickn33/agentic-awesome-skills",
    label: "Agentic Awesome Skills (Mega Catalog)",
    category: "Core Development",
    description: "Massive community catalog spanning full-stack engineering, cloud, and security."
  }
];

export function getConfigPath(ctx: RuntimeContext): string {
  return path.join(ctx.dataDir, "config.json");
}

export function getCachePath(ctx: RuntimeContext): string {
  return path.join(ctx.dataDir, "cache.json");
}

export function getGitReposDir(ctx: RuntimeContext): string {
  return path.join(ctx.dataDir, "repos");
}

export async function ensureDataDir(ctx: RuntimeContext): Promise<void> {
  await fs.mkdir(ctx.dataDir, { recursive: true });
}

export async function loadConfig(ctx: RuntimeContext): Promise<AppConfig> {
  const configPath = getConfigPath(ctx);
  try {
    const raw = await fs.readFile(configPath, "utf-8");
    const parsed = JSON.parse(raw) as Partial<AppConfig>;
    let githubRepos = Array.isArray(parsed.githubRepos) ? parsed.githubRepos : [...DEFAULT_CONFIG.githubRepos];

    // Auto-upgrade unmodified v0.1 3-repo default to the expanded dev + anti-slop starter set
    if (
      githubRepos.length === LEGACY_DEFAULT_REPOS.length &&
      LEGACY_DEFAULT_REPOS.every((r) => githubRepos.includes(r))
    ) {
      githubRepos = [...DEFAULT_CONFIG.githubRepos];
    }

    return {
      githubRepos,
      gitRepos: Array.isArray(parsed.gitRepos) ? parsed.gitRepos : [],
      registries: Array.isArray(parsed.registries) ? parsed.registries : [],
      cacheTtlMinutes:
        typeof parsed.cacheTtlMinutes === "number" && parsed.cacheTtlMinutes >= 0
          ? parsed.cacheTtlMinutes
          : DEFAULT_CONFIG.cacheTtlMinutes
    };
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return {
        githubRepos: [...DEFAULT_CONFIG.githubRepos],
        gitRepos: [],
        registries: [],
        cacheTtlMinutes: DEFAULT_CONFIG.cacheTtlMinutes
      };
    }
    throw err;
  }
}

export async function saveConfig(ctx: RuntimeContext, config: AppConfig): Promise<void> {
  await ensureDataDir(ctx);
  const configPath = getConfigPath(ctx);
  await fs.writeFile(configPath, JSON.stringify(config, null, 2) + "\n", "utf-8");
}

const SCP_GIT_URL_RE = /^[A-Za-z0-9._-]+@[A-Za-z0-9][A-Za-z0-9.-]*:[A-Za-z0-9._/@~+-]+$/;
const SAFE_GIT_BRANCH_RE = /^[A-Za-z0-9][A-Za-z0-9._/+-]{0,127}$/;

export function validateGitRepoUrl(rawUrl: string, options?: { allowLocalPath?: boolean }): string {
  const url = rawUrl.trim();
  if (!url) {
    throw new Error("Git repository URL is required.");
  }
  if (url.startsWith("-") || /[\s\0\r\n]/.test(url) || url.includes("::")) {
    throw new Error(`Invalid Git repository URL "${rawUrl}".`);
  }

  if (options?.allowLocalPath && path.isAbsolute(url)) {
    return url;
  }

  if (SCP_GIT_URL_RE.test(url)) {
    return url;
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(
      `Invalid Git repository URL "${rawUrl}". Use https://, http://, ssh://, or git@host:org/repo.git.`
    );
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:" && parsed.protocol !== "ssh:") {
    throw new Error(
      `Unsupported Git protocol "${parsed.protocol}" in "${rawUrl}". Only https://, http://, ssh://, and SCP SSH URLs are allowed.`
    );
  }
  if (!parsed.hostname || parsed.hostname.startsWith("-")) {
    throw new Error(`Invalid Git repository host in "${rawUrl}".`);
  }
  return url;
}

export function validateGitBranch(rawBranch: string): string {
  const branch = rawBranch.trim();
  if (
    !branch ||
    branch.startsWith("-") ||
    !SAFE_GIT_BRANCH_RE.test(branch) ||
    branch.includes("..") ||
    branch.includes("@{") ||
    branch.startsWith("/") ||
    branch.endsWith("/") ||
    branch.endsWith(".lock")
  ) {
    throw new Error(`Invalid Git branch name "${rawBranch}".`);
  }
  return branch;
}

export async function addGithubRepo(ctx: RuntimeContext, repo: string): Promise<AppConfig> {
  const cleaned = repo.trim().replace(/^https?:\/\/github\.com\//i, "").replace(/\.git$/, "").replace(/\/+$/, "");
  const [owner, repoName, ...rest] = cleaned.split("/");
  if (
    rest.length > 0 ||
    !owner ||
    !repoName ||
    owner === "." ||
    owner === ".." ||
    repoName === "." ||
    repoName === ".." ||
    !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(cleaned)
  ) {
    throw new Error(`Invalid GitHub repository format "${repo}". Expected "owner/repo".`);
  }
  const config = await loadConfig(ctx);
  if (!config.githubRepos.includes(cleaned)) {
    config.githubRepos.push(cleaned);
    await saveConfig(ctx, config);
  }
  return config;
}

export async function addGitRepo(
  ctx: RuntimeContext,
  source: GitRepoSource,
  options?: { allowLocalPath?: boolean }
): Promise<AppConfig> {
  const url = validateGitRepoUrl(source.url, { allowLocalPath: options?.allowLocalPath ?? true });
  const branch = source.branch?.trim() ? validateGitBranch(source.branch) : undefined;
  const name = source.name.trim() || deriveRepoName(url);
  const config = await loadConfig(ctx);
  const existingIdx = config.gitRepos.findIndex((r) => r.url === url || r.name === name);
  const entry: GitRepoSource = {
    name,
    url,
    ...(branch ? { branch } : {})
  };
  if (existingIdx >= 0) {
    config.gitRepos[existingIdx] = entry;
  } else {
    config.gitRepos.push(entry);
  }
  await saveConfig(ctx, config);
  return config;
}

export async function addRegistry(ctx: RuntimeContext, source: RegistrySource): Promise<AppConfig> {
  const url = source.url.trim();
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    throw new Error(`Invalid registry URL "${url}".`);
  }
  if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
    throw new Error(`Registry URL must use http or https: "${url}"`);
  }
  const name = source.name.trim() || parsedUrl.hostname;
  const config = await loadConfig(ctx);
  const existingIdx = config.registries.findIndex((r) => r.url === url || r.name === name);
  if (existingIdx >= 0) {
    config.registries[existingIdx] = { name, url };
  } else {
    config.registries.push({ name, url });
  }
  await saveConfig(ctx, config);
  return config;
}

export async function removeSource(ctx: RuntimeContext, ref: string): Promise<AppConfig> {
  const target = ref.trim();
  const config = await loadConfig(ctx);
  config.githubRepos = config.githubRepos.filter((r) => r !== target);
  config.gitRepos = config.gitRepos.filter((r) => r.url !== target && r.name !== target);
  config.registries = config.registries.filter((r) => r.url !== target && r.name !== target);
  await saveConfig(ctx, config);
  return config;
}

export async function loadCache(ctx: RuntimeContext): Promise<CacheFile> {
  const cachePath = getCachePath(ctx);
  try {
    const raw = await fs.readFile(cachePath, "utf-8");
    const parsed = JSON.parse(raw) as CacheFile;
    if (parsed && parsed.version === 1 && parsed.entries && typeof parsed.entries === "object") {
      return parsed;
    }
  } catch {
    // ignore missing or corrupt cache
  }
  return { version: 1, entries: {} };
}

export async function saveCache(ctx: RuntimeContext, cache: CacheFile): Promise<void> {
  await ensureDataDir(ctx);
  await fs.writeFile(getCachePath(ctx), JSON.stringify(cache, null, 2) + "\n", "utf-8");
}

function deriveRepoName(url: string): string {
  const trimmed = url.replace(/\.git$/, "").replace(/\/+$/, "");
  const parts = trimmed.split(/[/:]/).filter(Boolean);
  return parts[parts.length - 1] || "team-skills";
}
