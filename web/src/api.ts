import type {
  AgentId,
  AgentSetupInfo,
  AppConfig,
  AuditReport,
  CategoryMeta,
  LiveGitHubSearchResult,
  RecommendedRepoPack,
  SearchResult,
  SkillCategory,
  SkillDiffResult,
  SkillRecord,
  SkillScope,
  SyncStatus
} from "./types";

async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const resp = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {})
    }
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok && resp.status !== 409) {
    throw new Error(data.error || `Request failed (${resp.status})`);
  }
  return data as T;
}

export const api = {
  searchSkills(params: {
    q?: string;
    source?: string;
    category?: SkillCategory | "all" | "";
    agent?: string;
    installedOnly?: boolean;
    syncStatus?: SyncStatus | "";
  }) {
    const sp = new URLSearchParams();
    if (params.q) sp.set("q", params.q);
    if (params.source && params.source !== "all") sp.set("source", params.source);
    if (params.category && params.category !== "all") sp.set("category", params.category);
    if (params.agent) sp.set("agent", params.agent);
    if (params.installedOnly) sp.set("installedOnly", "true");
    if (params.syncStatus) sp.set("syncStatus", params.syncStatus);
    sp.set("limit", "300");
    return apiFetch<{
      count: number;
      results: SearchResult[];
      categories?: CategoryMeta[];
      categoryCounts?: Record<SkillCategory, number>;
    }>(`/api/skills?${sp.toString()}`);
  },

  searchGitHubLive(q: string, limit = 24) {
    const sp = new URLSearchParams({ q, limit: String(limit) });
    return apiFetch<LiveGitHubSearchResult>(`/api/github/search?${sp.toString()}`);
  },

  trackAndIndexGitHubRepo(repo: string) {
    return apiFetch<{ config: AppConfig; summary: { totalCount: number; localCount: number; remoteCount: number } }>(
      "/api/github/track",
      {
        method: "POST",
        body: JSON.stringify({ repo })
      }
    );
  },

  getRecommendedPacks() {
    return apiFetch<{ packs: RecommendedRepoPack[] }>("/api/sources/recommended");
  },

  getDetail(id: string) {
    return apiFetch<{
      skill: SkillRecord;
      markdown: string;
      validation: { valid: boolean; errors: string[]; warnings: string[] };
    }>(`/api/skills/detail?id=${encodeURIComponent(id)}`);
  },

  getFile(id: string, filePath: string) {
    return apiFetch<{ path: string; content: string; isBinary: boolean }>(
      `/api/skills/file?id=${encodeURIComponent(id)}&path=${encodeURIComponent(filePath)}`
    );
  },

  auditSkill(id: string) {
    return apiFetch<AuditReport>(`/api/skills/audit?id=${encodeURIComponent(id)}`);
  },

  diffSkill(name: string, from: AgentId, to: AgentId, scope: SkillScope) {
    return apiFetch<SkillDiffResult>(
      `/api/skills/diff?name=${encodeURIComponent(name)}&from=${from}&to=${to}&scope=${scope}`
    );
  },

  installSkill(payload: {
    id: string;
    targets: AgentId[];
    scope: SkillScope;
    acknowledgeRisk?: boolean;
  }) {
    return apiFetch<{
      installed: boolean;
      blockedByAudit?: boolean;
      skillName: string;
      targets: Array<{ agent: AgentId; path: string }>;
      audit: AuditReport;
    }>("/api/skills/install", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  },

  uninstallSkill(name: string, targets: AgentId[], scope: SkillScope) {
    return apiFetch<{ name: string; results: Array<{ agent: AgentId; removed: boolean }> }>(
      `/api/skills/${encodeURIComponent(name)}`,
      {
        method: "DELETE",
        body: JSON.stringify({ targets, scope })
      }
    );
  },

  saveMarkdown(name: string, content: string, targets: AgentId[], scope: SkillScope) {
    return apiFetch<{ savedTo: Array<{ agent: AgentId; path: string }> }>(
      `/api/skills/${encodeURIComponent(name)}/content`,
      {
        method: "PUT",
        body: JSON.stringify({ content, targets, scope })
      }
    );
  },

  syncSkill(payload: { from: AgentId; to: AgentId[]; skillName?: string; scope: SkillScope }) {
    return apiFetch<unknown>("/api/skills/sync", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  },

  refreshIndex(includeRemote = true, forceRemote = false) {
    return apiFetch<{
      localCount: number;
      remoteCount: number;
      totalCount: number;
      errors: Array<{ source: string; error: string }>;
    }>("/api/index/refresh", {
      method: "POST",
      body: JSON.stringify({ includeRemote, forceRemote })
    });
  },

  getSources() {
    return apiFetch<AppConfig>("/api/sources");
  },

  addGithubRepo(repo: string) {
    return apiFetch<AppConfig>("/api/sources/github", {
      method: "POST",
      body: JSON.stringify({ repo })
    });
  },

  addGitRepo(payload: { name?: string; url: string; branch?: string }) {
    return apiFetch<AppConfig>("/api/sources/git", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  },

  addRegistry(payload: { name?: string; url: string }) {
    return apiFetch<AppConfig>("/api/sources/registry", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  },

  removeSource(ref: string) {
    return apiFetch<AppConfig>("/api/sources", {
      method: "DELETE",
      body: JSON.stringify({ ref })
    });
  },

  getSetupStatus() {
    return apiFetch<{ agents: AgentSetupInfo[] }>("/api/setup/status");
  },

  applySetup(payload: { agents: AgentId[]; dryRun?: boolean; antigravityPlugin?: boolean }) {
    return apiFetch<{
      actions: Array<{
        agent: AgentId;
        targetPath: string;
        action: string;
        backupPath?: string;
        preview: string;
      }>;
    }>("/api/setup/apply", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  }
};
