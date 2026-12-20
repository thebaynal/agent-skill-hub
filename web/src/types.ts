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
    pillClass: "bg-[#f59e0b]/15 text-[#b45309] border-[#f59e0b]/35"
  },
  development: {
    label: "Core Development",
    shortLabel: "Development",
    pillClass: "bg-[#14161a]/8 text-[#14161a] border-[#14161a]/20"
  },
  "frontend-ui": {
    label: "Frontend & UI",
    shortLabel: "Frontend & UI",
    pillClass: "bg-[#6e7bf2]/15 text-[#4956d4] border-[#6e7bf2]/35"
  },
  "backend-api": {
    label: "Backend & APIs",
    shortLabel: "Backend",
    pillClass: "bg-teal-500/15 text-teal-800 border-teal-500/30"
  },
  "ai-agents": {
    label: "AI & Agents",
    shortLabel: "AI & Agents",
    pillClass: "bg-violet-500/15 text-violet-800 border-violet-500/30"
  },
  "testing-security": {
    label: "Testing & Security",
    shortLabel: "Testing & Sec",
    pillClass: "bg-rose-500/14 text-rose-700 border-rose-500/30"
  },
  "devops-cloud": {
    label: "DevOps & Cloud",
    shortLabel: "DevOps",
    pillClass: "bg-sky-500/15 text-sky-800 border-sky-500/30"
  },
  "docs-workflow": {
    label: "Docs & Workflow",
    shortLabel: "Docs & Flow",
    pillClass: "bg-stone-500/12 text-stone-700 border-stone-500/25"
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
    accentHex: string;
    subtitle: string;
  }
> = {
  claude: {
    label: "Claude Code",
    short: "Claude",
    colorClass: "text-[#c96432]",
    badgeClass: "bg-[#f59e0b]/14 text-[#b45309] border-[#f59e0b]/35",
    accentHex: "#f59e0b",
    subtitle: "~/.claude/skills"
  },
  codex: {
    label: "OpenAI Codex",
    short: "Codex",
    colorClass: "text-[#14161a]",
    badgeClass: "bg-[#14161a]/8 text-[#14161a] border-[#14161a]/20",
    accentHex: "#14161a",
    subtitle: "~/.codex/skills"
  },
  antigravity: {
    label: "Antigravity",
    short: "Antigravity",
    colorClass: "text-[#5865e8]",
    badgeClass: "bg-[#6e7bf2]/15 text-[#4956d4] border-[#6e7bf2]/35",
    accentHex: "#6e7bf2",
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
