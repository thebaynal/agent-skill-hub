import { createRuntimeContext } from "./agents.js";
import { categorizeSkill, SKILL_CATEGORIES } from "./categories.js";
import {
  addGithubRepo,
  addGitRepo,
  addRegistry,
  loadCache,
  loadConfig,
  RECOMMENDED_REPO_PACKS,
  removeSource,
  saveCache
} from "./config.js";
import { diffSkillAcrossAgents } from "./diff.js";
import {
  auditSkill,
  installSkill,
  loadSkillFileBuffer,
  saveSkillMarkdown,
  syncSkillFromAgent,
  uninstallSkill,
  type InstallOptions,
  type InstallResult,
  type SyncResult
} from "./installer.js";
import { validateSkillMarkdown } from "./parser.js";
import { SkillSearchIndex } from "./search.js";
import { applyAgentSetup, getAgentsSetupStatus, type SetupApplyOptions } from "./setup.js";
import { indexExistingGitRepo, syncAndIndexGitRepo } from "./sources/git.js";
import { searchAllGitHubSkills } from "./sources/github-live.js";
import { fetchGitHubRepoSkills } from "./sources/github.js";
import { computeSyncStatus, createEmptyInstalls, scanLocalSkills } from "./sources/local.js";
import { fetchRegistrySkills } from "./sources/registry.js";
import type {
  AgentId,
  AgentSetupInfo,
  AppConfig,
  AuditReport,
  GitRepoSource,
  LiveGitHubSearchResult,
  RegistrySource,
  RuntimeContext,
  SearchOptions,
  SearchResult,
  SkillCategory,
  SkillDiffResult,
  SkillRecord,
  SkillScope
} from "./types.js";

export interface RefreshOptions {
  includeRemote?: boolean;
  forceRemote?: boolean;
}

export interface RefreshSummary {
  localCount: number;
  remoteCount: number;
  totalCount: number;
  errors: Array<{ source: string; error: string }>;
}

export class SkillSearchService {
  readonly ctx: RuntimeContext;
  private readonly index = new SkillSearchIndex();
  private readonly liveSkills = new Map<string, SkillRecord>();
  private initialized = false;
  private initPromise: Promise<void> | null = null;

  constructor(contextOverrides?: Partial<RuntimeContext>) {
    this.ctx = createRuntimeContext(contextOverrides);
  }

  async ensureLoaded(): Promise<void> {
    if (this.initialized) return;
    if (!this.initPromise) {
      this.initPromise = this.refresh({ includeRemote: false })
        .then(() => {
          this.initialized = true;
        })
        .finally(() => {
          this.initPromise = null;
        });
    }
    await this.initPromise;
  }

  async refresh(options: RefreshOptions = {}): Promise<RefreshSummary> {
    const config = await loadConfig(this.ctx);
    const cache = await loadCache(this.ctx);
    const errors: Array<{ source: string; error: string }> = [];

    const localSkills = await scanLocalSkills(this.ctx);
    const localByName = new Map(localSkills.map((s) => [s.name, s]));

    const remoteSkills: SkillRecord[] = [];
    const ttlMs = config.cacheTtlMinutes * 60 * 1000;
    const nowMs = Date.now();
    let cacheDirty = false;

    const isFresh = (fetchedAt?: string): boolean => {
      if (!fetchedAt || options.forceRemote) return false;
      const age = nowMs - Date.parse(fetchedAt);
      return Number.isFinite(age) && age >= 0 && age < ttlMs;
    };

    // 1. Private / team Git repos
    for (const gitRepo of config.gitRepos) {
      const key = `git:${gitRepo.url}`;
      try {
        let skills: SkillRecord[];
        if (options.includeRemote && (!isFresh(cache.entries[key]?.fetchedAt) || options.forceRemote)) {
          skills = await syncAndIndexGitRepo(this.ctx, gitRepo);
          cache.entries[key] = {
            sourceKey: key,
            sourceType: "git",
            fetchedAt: new Date().toISOString(),
            skills
          };
          cacheDirty = true;
        } else if (cache.entries[key]) {
          skills = cache.entries[key].skills;
        } else {
          skills = await indexExistingGitRepo(this.ctx, gitRepo);
        }
        remoteSkills.push(...skills);
      } catch (err) {
        errors.push({ source: `git:${gitRepo.name}`, error: err instanceof Error ? err.message : String(err) });
        if (cache.entries[key]) {
          remoteSkills.push(...cache.entries[key].skills);
        }
      }
    }

    // 2. Public GitHub repos
    for (const repo of config.githubRepos) {
      const key = `github:${repo}`;
      const existing = cache.entries[key];
      if (options.includeRemote && (!isFresh(existing?.fetchedAt) || options.forceRemote)) {
        try {
          const res = await fetchGitHubRepoSkills(repo, options.forceRemote ? undefined : existing?.etag);
          if (res.notModified && existing) {
            existing.fetchedAt = new Date().toISOString();
            cacheDirty = true;
            remoteSkills.push(...existing.skills);
          } else {
            cache.entries[key] = {
              sourceKey: key,
              sourceType: "github",
              etag: res.etag,
              fetchedAt: new Date().toISOString(),
              skills: res.skills
            };
            cacheDirty = true;
            remoteSkills.push(...res.skills);
          }
        } catch (err) {
          errors.push({ source: `github:${repo}`, error: err instanceof Error ? err.message : String(err) });
          if (existing) remoteSkills.push(...existing.skills);
        }
      } else if (existing) {
        remoteSkills.push(...existing.skills);
      }
    }

    // 3. Public / team JSON registries
    for (const reg of config.registries) {
      const key = `registry:${reg.url}`;
      const existing = cache.entries[key];
      if (options.includeRemote && (!isFresh(existing?.fetchedAt) || options.forceRemote)) {
        try {
          const skills = await fetchRegistrySkills(reg);
          cache.entries[key] = {
            sourceKey: key,
            sourceType: "registry",
            fetchedAt: new Date().toISOString(),
            skills
          };
          cacheDirty = true;
          remoteSkills.push(...skills);
        } catch (err) {
          errors.push({ source: `registry:${reg.name}`, error: err instanceof Error ? err.message : String(err) });
          if (existing) remoteSkills.push(...existing.skills);
        }
      } else if (existing) {
        remoteSkills.push(...existing.skills);
      }
    }

    if (cacheDirty) {
      await saveCache(this.ctx, cache);
    }

    // Annotate remote records with current local installation status and backfill category if missing
    const annotatedRemote = remoteSkills.map((remote) => {
      const category =
        remote.category ??
        categorizeSkill({
          name: remote.name,
          description: remote.description,
          tags: remote.tags,
          sourceRef: remote.sourceRef,
          bodyExcerpt: remote.bodyExcerpt
        });
      const localMatch = localByName.get(remote.name);
      if (!localMatch) {
        return {
          ...remote,
          category,
          installs: createEmptyInstalls(),
          syncStatus: "uninstalled" as const
        };
      }
      return {
        ...remote,
        category,
        installs: localMatch.installs,
        syncStatus: computeSyncStatus(localMatch.installs)
      };
    });

    const combined = [...localSkills, ...annotatedRemote];
    this.index.rebuild(combined);
    this.initialized = true;

    return {
      localCount: localSkills.length,
      remoteCount: annotatedRemote.length,
      totalCount: combined.length,
      errors
    };
  }

  async search(options: SearchOptions = {}): Promise<SearchResult[]> {
    await this.ensureLoaded();
    return this.index.search(options);
  }

  async listInstalled(agent?: AgentId, scope?: SkillScope): Promise<SkillRecord[]> {
    await this.ensureLoaded();
    return this.index
      .getAll()
      .filter((s) => s.sourceType === "local")
      .filter((s) => {
        if (!agent) return true;
        if (scope) return s.installs[scope][agent].installed;
        return s.installs.global[agent].installed || s.installs.workspace[agent].installed;
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async getSkill(idOrName: string): Promise<SkillRecord | undefined> {
    await this.ensureLoaded();
    const direct = this.index.getById(idOrName);
    if (direct) return direct;

    const liveDirect = this.liveSkills.get(idOrName);
    if (liveDirect) return liveDirect;

    const localMatch = this.index.getById(`local:${idOrName}`);
    if (localMatch) return localMatch;

    return (
      this.index.getAll().find((s) => s.name === idOrName) ??
      Array.from(this.liveSkills.values()).find((s) => s.name === idOrName)
    );
  }

  async searchGitHubLive(query: string, limit = 24): Promise<LiveGitHubSearchResult> {
    await this.ensureLoaded();
    const config = await loadConfig(this.ctx);
    const localSkills = await this.listInstalled();
    const localByName = new Map(localSkills.map((s) => [s.name, s]));

    const result = await searchAllGitHubSkills(query, config.githubRepos, limit);

    const enrichedSkills = result.skills.map((skill) => {
      const localMatch = localByName.get(skill.name);
      const enriched: SkillRecord = localMatch
        ? {
            ...skill,
            installs: localMatch.installs,
            syncStatus: computeSyncStatus(localMatch.installs)
          }
        : skill;
      this.liveSkills.set(enriched.id, enriched);
      return enriched;
    });

    return {
      ...result,
      skills: enrichedSkills
    };
  }

  async trackAndRefreshGithubRepo(repo: string): Promise<{
    config: AppConfig;
    summary: RefreshSummary;
  }> {
    const config = await addGithubRepo(this.ctx, repo);
    const summary = await this.refresh({ includeRemote: true, forceRemote: false });
    return { config, summary };
  }

  async getCategorySummary(): Promise<{
    categories: typeof SKILL_CATEGORIES;
    counts: Record<SkillCategory, number>;
  }> {
    await this.ensureLoaded();
    const counts: Record<SkillCategory, number> = {
      "anti-slop": 0,
      development: 0,
      "frontend-ui": 0,
      "backend-api": 0,
      "ai-agents": 0,
      "testing-security": 0,
      "devops-cloud": 0,
      "docs-workflow": 0
    };
    for (const skill of this.index.getAll()) {
      counts[skill.category] = (counts[skill.category] ?? 0) + 1;
    }
    return { categories: SKILL_CATEGORIES, counts };
  }

  async getRecommendedPacks() {
    const config = await loadConfig(this.ctx);
    const tracked = new Set(config.githubRepos.map((r) => r.toLowerCase()));
    return RECOMMENDED_REPO_PACKS.map((p) => ({
      ...p,
      tracked: tracked.has(p.repo.toLowerCase())
    }));
  }

  async getSkillDetail(idOrName: string): Promise<{
    skill: SkillRecord;
    markdown: string;
    validation: ReturnType<typeof validateSkillMarkdown>;
  }> {
    const skill = await this.getSkill(idOrName);
    if (!skill) {
      throw new Error(`Skill not found: "${idOrName}"`);
    }
    const buf = await loadSkillFileBuffer(skill, "SKILL.md");
    const markdown = buf.toString("utf-8");
    const validation = validateSkillMarkdown(markdown, skill.name);
    return { skill, markdown, validation };
  }

  async getSkillFile(idOrName: string, relativePath: string): Promise<{ path: string; content: string; isBinary: boolean }> {
    const skill = await this.getSkill(idOrName);
    if (!skill) {
      throw new Error(`Skill not found: "${idOrName}"`);
    }
    const buf = await loadSkillFileBuffer(skill, relativePath);
    const sample = buf.subarray(0, Math.min(buf.length, 4096));
    const isBinary = sample.includes(0);
    return {
      path: relativePath,
      isBinary,
      content: isBinary ? `[Binary file: ${buf.length} bytes]` : buf.toString("utf-8")
    };
  }

  async audit(idOrName: string): Promise<AuditReport> {
    const skill = await this.getSkill(idOrName);
    if (!skill) {
      throw new Error(`Skill not found: "${idOrName}"`);
    }
    return auditSkill(skill);
  }

  async diff(
    skillName: string,
    fromAgent: AgentId,
    toAgent: AgentId,
    scope: SkillScope = "global"
  ): Promise<SkillDiffResult> {
    return diffSkillAcrossAgents(this.ctx, skillName, fromAgent, toAgent, scope);
  }

  async install(idOrName: string, options: InstallOptions): Promise<InstallResult> {
    const skill = await this.getSkill(idOrName);
    if (!skill) {
      throw new Error(`Skill not found: "${idOrName}"`);
    }
    const result = await installSkill(this.ctx, skill, options);
    if (result.installed) {
      await this.refresh({ includeRemote: false });
    }
    return result;
  }

  async uninstall(
    skillName: string,
    targets: AgentId[],
    scope: SkillScope = "global"
  ): Promise<Array<{ agent: AgentId; removed: boolean; path: string }>> {
    const res = await uninstallSkill(this.ctx, skillName, targets, scope);
    await this.refresh({ includeRemote: false });
    return res;
  }

  async saveMarkdown(
    skillName: string,
    content: string,
    targets: AgentId[],
    scope: SkillScope = "global"
  ): Promise<{
    savedTo: Array<{ agent: AgentId; path: string }>;
    validation: ReturnType<typeof validateSkillMarkdown>;
  }> {
    const res = await saveSkillMarkdown(this.ctx, skillName, content, targets, scope);
    await this.refresh({ includeRemote: false });
    return res;
  }

  async sync(
    skillName: string,
    fromAgent: AgentId,
    toAgents: AgentId[],
    scope: SkillScope = "global"
  ): Promise<SyncResult> {
    const res = await syncSkillFromAgent(this.ctx, skillName, fromAgent, toAgents, scope);
    await this.refresh({ includeRemote: false });
    return res;
  }

  async syncAllFrom(
    fromAgent: AgentId,
    toAgents: AgentId[],
    scope: SkillScope = "global"
  ): Promise<SyncResult[]> {
    const installed = await this.listInstalled(fromAgent, scope);
    const results: SyncResult[] = [];
    for (const skill of installed) {
      const state = skill.installs[scope][fromAgent];
      if (!state.installed || state.readOnly) continue;
      results.push(await syncSkillFromAgent(this.ctx, skill.name, fromAgent, toAgents, scope));
    }
    await this.refresh({ includeRemote: false });
    return results;
  }

  async getConfig(): Promise<AppConfig> {
    return loadConfig(this.ctx);
  }

  async addGithubRepo(repo: string): Promise<AppConfig> {
    return addGithubRepo(this.ctx, repo);
  }

  async addGitRepo(source: GitRepoSource): Promise<AppConfig> {
    return addGitRepo(this.ctx, source);
  }

  async addRegistry(source: RegistrySource): Promise<AppConfig> {
    return addRegistry(this.ctx, source);
  }

  async removeSource(ref: string): Promise<AppConfig> {
    return removeSource(this.ctx, ref);
  }

  async getAgentSetupStatus(): Promise<AgentSetupInfo[]> {
    await this.ensureLoaded();
    return getAgentsSetupStatus(this.ctx, this.index.getAll());
  }

  async applySetup(options: SetupApplyOptions) {
    return applyAgentSetup(this.ctx, options);
  }
}
