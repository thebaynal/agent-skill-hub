export type AgentId = "claude" | "codex" | "antigravity";
export type SkillScope = "global" | "workspace";
export type SkillSourceType = "local" | "git" | "github" | "registry";
export type RiskLevel = "low" | "medium" | "high";
export type SyncStatus = "uninstalled" | "single-agent" | "synced" | "diverged";
export type SkillCategory =
  | "anti-slop"
  | "development"
  | "frontend-ui"
  | "backend-api"
  | "ai-agents"
  | "testing-security"
  | "devops-cloud"
  | "docs-workflow";

export const ALL_AGENTS: readonly AgentId[] = ["claude", "codex", "antigravity"] as const;

export interface AgentInstallState {
  installed: boolean;
  path?: string;
  contentHash?: string;
  readOnly?: boolean;
  sourceLabel?: string;
}

export interface SkillFrontmatter {
  name: string;
  description: string;
  license?: string;
  compatibility?: string;
  allowedTools?: string;
  metadata?: Record<string, unknown>;
}

export interface SkillRecord {
  id: string;
  name: string;
  description: string;
  sourceType: SkillSourceType;
  sourceRef: string;
  sourcePath?: string;
  defaultBranch?: string;
  rawBaseUrl?: string;
  frontmatter: SkillFrontmatter;
  bodyExcerpt: string;
  category: SkillCategory;
  tags: string[];
  files: string[];
  hasScripts: boolean;
  hasReferences: boolean;
  hasAssets: boolean;
  stars?: number;
  repoUrl?: string;
  installs: {
    global: Record<AgentId, AgentInstallState>;
    workspace: Record<AgentId, AgentInstallState>;
  };
  syncStatus: SyncStatus;
  updatedAt: string;
}

export interface SearchOptions {
  query?: string;
  source?: "all" | SkillSourceType | "remote";
  category?: SkillCategory | "all";
  agent?: AgentId;
  installedOnly?: boolean;
  syncStatus?: SyncStatus;
  limit?: number;
}

export interface GitHubDiscoveredRepo {
  repo: string;
  description: string;
  stars: number;
  url: string;
  defaultBranch: string;
  tracked: boolean;
  skillCount?: number;
}

export interface LiveGitHubSearchResult {
  query: string;
  mode: "code+repo" | "repo";
  authenticated: boolean;
  skills: SkillRecord[];
  repos: GitHubDiscoveredRepo[];
  rateLimitRemaining?: number;
  warning?: string;
}

export interface SearchResult {
  skill: SkillRecord;
  score: number;
}

export type AuditCategory =
  | "prompt-injection"
  | "shell-execution"
  | "credential-access"
  | "network-exfil"
  | "obfuscation"
  | "metadata";

export interface AuditFinding {
  ruleId: string;
  severity: RiskLevel;
  category: AuditCategory;
  file: string;
  line?: number;
  snippet?: string;
  message: string;
}

export interface AuditReport {
  skillId: string;
  skillName: string;
  riskLevel: RiskLevel;
  score: number;
  findings: AuditFinding[];
  inspectedFiles: string[];
  summary: string;
}

export interface FileDiffEntry {
  file: string;
  status: "unchanged" | "modified" | "added" | "removed";
  patch?: string;
  leftContent?: string;
  rightContent?: string;
}

export interface SkillDiffResult {
  skillName: string;
  scope: SkillScope;
  fromAgent: AgentId;
  toAgent: AgentId;
  identical: boolean;
  files: FileDiffEntry[];
}

export interface GitRepoSource {
  name: string;
  url: string;
  branch?: string;
}

export interface RegistrySource {
  name: string;
  url: string;
}

export interface AppConfig {
  githubRepos: string[];
  gitRepos: GitRepoSource[];
  registries: RegistrySource[];
  cacheTtlMinutes: number;
}

export interface RemoteCacheEntry {
  sourceKey: string;
  sourceType: Exclude<SkillSourceType, "local">;
  etag?: string;
  fetchedAt: string;
  skills: SkillRecord[];
}

export interface CacheFile {
  version: number;
  entries: Record<string, RemoteCacheEntry>;
}

export interface AgentSetupInfo {
  agent: AgentId;
  label: string;
  globalSkillsDir: string;
  workspaceSkillsDir: string;
  mcpConfigPath: string;
  mcpConfigured: boolean;
  installedGlobalCount: number;
  installedWorkspaceCount: number;
  configSnippet: string;
}

export interface RuntimeContext {
  homeDir: string;
  cwd: string;
  dataDir: string;
}
