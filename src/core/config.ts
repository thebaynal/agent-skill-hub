import fs from "node:fs/promises";
import path from "node:path";
import type { AppConfig, CacheFile, GitRepoSource, RegistrySource, RuntimeContext } from "./types.js";

export const DEFAULT_CONFIG: AppConfig = {
  githubRepos: [
    "anthropics/skills",
    "openai/skills",
    "vercel-labs/agent-skills"
  ],
  gitRepos: [],
  registries: [],
  cacheTtlMinutes: 60
};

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
    return {
      githubRepos: Array.isArray(parsed.githubRepos) ? parsed.githubRepos : [...DEFAULT_CONFIG.githubRepos],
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

export async function addGithubRepo(ctx: RuntimeContext, repo: string): Promise<AppConfig> {
  const cleaned = repo.trim().replace(/^https?:\/\/github\.com\//i, "").replace(/\.git$/, "").replace(/\/+$/, "");
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(cleaned)) {
    throw new Error(`Invalid GitHub repository format "${repo}". Expected "owner/repo".`);
  }
  const config = await loadConfig(ctx);
  if (!config.githubRepos.includes(cleaned)) {
    config.githubRepos.push(cleaned);
    await saveConfig(ctx, config);
  }
  return config;
}

export async function addGitRepo(ctx: RuntimeContext, source: GitRepoSource): Promise<AppConfig> {
  const url = source.url.trim();
  const name = source.name.trim() || deriveRepoName(url);
  if (!url) {
    throw new Error("Git repository URL is required.");
  }
  const config = await loadConfig(ctx);
  const existingIdx = config.gitRepos.findIndex((r) => r.url === url || r.name === name);
  const entry: GitRepoSource = {
    name,
    url,
    ...(source.branch?.trim() ? { branch: source.branch.trim() } : {})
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
