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

export interface CategoryMeta {
  id: SkillCategory;
  label: string;
  shortLabel: string;
  description: string;
}

export const CATEGORY_META: Record<
  SkillCategory,
  { label: string; shortLabel: string; pillClass: string }
> = {
  "anti-slop": {
    label: "Anti-AI Slop",
    shortLabel: "Anti-Slop",
    pillClass: "bg-amber-soft text-amber-ink border-amber/35"
  },
  development: {
    label: "Core Development",
    shortLabel: "Development",
    pillClass: "bg-surface-well text-ink border-rule"
  },
  "frontend-ui": {
    label: "Frontend & UI",
    shortLabel: "Frontend & UI",
    pillClass: "bg-accent-soft text-accent-ink border-accent/35"
  },
  "backend-api": {
    label: "Backend & APIs",
    shortLabel: "Backend",
    pillClass: "bg-teal-soft text-teal-ink border-teal-ink/25"
  },
  "ai-agents": {
    label: "AI & Agents",
    shortLabel: "AI & Agents",
    pillClass: "bg-violet-soft text-violet-ink border-violet-ink/25"
  },
  "testing-security": {
    label: "Testing & Security",
    shortLabel: "Testing & Sec",
    pillClass: "bg-danger-soft text-danger-ink border-danger/30"
  },
  "devops-cloud": {
    label: "DevOps & Cloud",
    shortLabel: "DevOps",
    pillClass: "bg-sky-soft text-sky-ink border-sky-ink/25"
  },
  "docs-workflow": {
    label: "Docs & Workflow",
    shortLabel: "Docs & Flow",
    pillClass: "bg-stone-soft text-stone-ink border-stone-ink/25"
  }
};

export const ALL_CATEGORIES: SkillCategory[] = [
  "anti-slop",
  "development",
  "frontend-ui",
  "backend-api",
  "ai-agents",
  "testing-security",
  "devops-cloud",
  "docs-workflow"
];

export const ALL_AGENTS: AgentId[] = ["claude", "codex", "antigravity"];

export const AGENT_META: Record<
  AgentId,
  {
    label: string;
    short: string;
    colorClass: string;
    badgeClass: string;
    subtitle: string;
  }
> = {
  claude: {
    label: "Claude Code",
    short: "Claude",
    colorClass: "text-amber-ink",
    badgeClass: "bg-amber-soft text-amber-ink border-amber/35",
    subtitle: "~/.claude/skills"
  },
  codex: {
    label: "OpenAI Codex",
    short: "Codex",
    colorClass: "text-ink",
    badgeClass: "bg-surface-well text-ink border-rule",
    subtitle: "~/.codex/skills"
  },
  antigravity: {
    label: "Antigravity",
    short: "Antigravity",
    colorClass: "text-accent-ink",
    badgeClass: "bg-accent-soft text-accent-ink border-accent/35",
    subtitle: "~/.gemini/config/skills"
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

export interface RecommendedRepoPack {
  repo: string;
  label: string;
  category: string;
  description: string;
  tracked: boolean;
}
