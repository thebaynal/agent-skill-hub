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
  { label: string; shortLabel: string; tagClass: string }
> = {
  "anti-slop": {
    label: "Anti-AI Slop",
    shortLabel: "Anti-Slop",
    tagClass: "border-accent/35 bg-accent-wash text-accent-deep"
  },
  development: {
    label: "Core Development",
    shortLabel: "Development",
    tagClass: "border-rule bg-paper-2 text-ink-2"
  },
  "frontend-ui": {
    label: "Frontend & UI",
    shortLabel: "Frontend & UI",
    tagClass: "border-rule bg-paper-2 text-ink-2"
  },
  "backend-api": {
    label: "Backend & APIs",
    shortLabel: "Backend",
    tagClass: "border-rule bg-paper-2 text-ink-2"
  },
  "ai-agents": {
    label: "AI & Agents",
    shortLabel: "AI & Agents",
    tagClass: "border-rule bg-paper-2 text-ink-2"
  },
  "testing-security": {
    label: "Testing & Security",
    shortLabel: "Testing & Sec",
    tagClass: "border-rule bg-paper-2 text-ink-2"
  },
  "devops-cloud": {
    label: "DevOps & Cloud",
    shortLabel: "DevOps",
    tagClass: "border-rule bg-paper-2 text-ink-2"
  },
  "docs-workflow": {
    label: "Docs & Workflow",
    shortLabel: "Docs & Flow",
    tagClass: "border-rule bg-paper-2 text-ink-2"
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
    activeClass: string;
    subtitle: string;
  }
> = {
  claude: {
    label: "Claude Code",
    short: "Claude",
    activeClass: "border-accent/35 bg-accent-wash text-accent-deep",
    subtitle: "~/.claude/skills"
  },
  codex: {
    label: "OpenAI Codex",
    short: "Codex",
    activeClass: "border-accent/35 bg-accent-wash text-accent-deep",
    subtitle: "~/.codex/skills"
  },
  antigravity: {
    label: "Antigravity",
    short: "Antigravity",
    activeClass: "border-accent/35 bg-accent-wash text-accent-deep",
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
