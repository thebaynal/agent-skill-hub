export type AgentId = "claude" | "codex" | "antigravity";
export type SkillScope = "global" | "workspace";
export type SkillSourceType = "local" | "git" | "github" | "registry";
export type RiskLevel = "low" | "medium" | "high";
export type SyncStatus = "uninstalled" | "single-agent" | "synced" | "diverged";

export const ALL_AGENTS: AgentId[] = ["claude", "codex", "antigravity"];

export const AGENT_META: Record<
  AgentId,
  { label: string; short: string; colorClass: string; badgeClass: string }
> = {
  claude: {
    label: "Claude Code",
    short: "Claude",
    colorClass: "text-amber-300",
    badgeClass: "bg-amber-500/15 text-amber-300 border-amber-500/30"
  },
  codex: {
    label: "OpenAI Codex",
    short: "Codex",
    colorClass: "text-emerald-300",
    badgeClass: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
  },
  antigravity: {
    label: "Antigravity",
    short: "Antigravity",
    colorClass: "text-indigo-300",
    badgeClass: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30"
  }
};

export interface AgentInstallState {
  installed: boolean;
  path?: string;
  contentHash?: string;
  readOnly?: boolean;
  sourceLabel?: string;
}

export interface SkillRecord {
  id: string;
  name: string;
  description: string;
  sourceType: SkillSourceType;
  sourceRef: string;
  sourcePath?: string;
  frontmatter: {
    name: string;
    description: string;
    license?: string;
    compatibility?: string;
    allowedTools?: string;
  };
  bodyExcerpt: string;
  tags: string[];
  files: string[];
  hasScripts: boolean;
  hasReferences: boolean;
  hasAssets: boolean;
  installs: {
    global: Record<AgentId, AgentInstallState>;
    workspace: Record<AgentId, AgentInstallState>;
  };
  syncStatus: SyncStatus;
  updatedAt: string;
}

export interface SearchResult {
  skill: SkillRecord;
  score: number;
}

export interface AuditFinding {
  ruleId: string;
  severity: RiskLevel;
  category: string;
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

export interface AppConfig {
  githubRepos: string[];
  gitRepos: Array<{ name: string; url: string; branch?: string }>;
  registries: Array<{ name: string; url: string }>;
  cacheTtlMinutes: number;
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
