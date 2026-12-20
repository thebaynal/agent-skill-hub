import type { SkillCategory } from "./types.js";

export interface CategoryMeta {
  id: SkillCategory;
  label: string;
  shortLabel: string;
  description: string;
}

export const SKILL_CATEGORIES: readonly CategoryMeta[] = [
  {
    id: "anti-slop",
    label: "Anti-AI Slop",
    shortLabel: "Anti-Slop",
    description: "Strip AI tropes, generic UI defaults, bloated prose, and enforce authentic polish."
  },
  {
    id: "development",
    label: "Core Development",
    shortLabel: "Development",
    description: "Planning, architecture, code review, refactoring, clean code, and engineering workflows."
  },
  {
    id: "frontend-ui",
    label: "Frontend & UI",
    shortLabel: "Frontend & UI",
    description: "React, Next.js, CSS, Tailwind, design systems, accessibility, and web performance."
  },
  {
    id: "backend-api",
    label: "Backend & APIs",
    shortLabel: "Backend",
    description: "APIs, databases, authentication, queues, schedules, storage, and server runtimes."
  },
  {
    id: "ai-agents",
    label: "AI & Agents",
    shortLabel: "AI & Agents",
    description: "MCP servers, AI SDK, prompts, multi-agent systems, evals, and skill authoring."
  },
  {
    id: "testing-security",
    label: "Testing & Security",
    shortLabel: "Testing & Sec",
    description: "TDD, verification, debugging, Playwright/Vitest, WAF, CSP, bot defense, and security audits."
  },
  {
    id: "devops-cloud",
    label: "DevOps & Cloud",
    shortLabel: "DevOps",
    description: "CI/CD, deployments, Docker, domains, CDN caching, tracing, observability, and sandboxes."
  },
  {
    id: "docs-workflow",
    label: "Docs & Workflow",
    shortLabel: "Docs & Flow",
    description: "PDF/DOCX/XLSX/PPTX processing, Git workflows, technical writing, and team tools."
  }
] as const;

export interface CategorizeInput {
  name: string;
  description: string;
  tags?: string[];
  sourceRef?: string;
  bodyExcerpt?: string;
  frontmatterCategory?: string;
}

const ANTI_SLOP_RE =
  /\b(anti[-_\s]?slop|antislop|unslop|no[-_\s]?ai[-_\s]?design[-_\s]?slop|stop[-_\s]?slop|humaniz(e|er|ing)|ai[-_\s]?slop|de[-_\s]?slop|signs of ai writing|generic ai|cookie[-_\s]?cutter|slop)\b/i;

const RULES: Array<{ category: SkillCategory; score: number; pattern: RegExp }> = [
  // Anti-AI Slop (highest priority when matched)
  { category: "anti-slop", score: 12, pattern: ANTI_SLOP_RE },
  {
    category: "anti-slop",
    score: 5,
    pattern: /\b(generic ui|purple gradient|boilerplate copy|ai writing tells|prose polish|human voice|clean aesthetics)\b/i
  },

  // Frontend & UI
  {
    category: "frontend-ui",
    score: 6,
    pattern:
      /\b(frontend|ui\/ux|tailwind|css|react|next\.?js|svelte|vue|web[-_\s]?design|design[-_\s]?system|typography|accessibility|a11y|theme|wallpaper|microfrontend|canvas|figma|component|responsive|animation|generative[-_\s]?ui|modern[-_\s]?web|core web vitals|lighthouse)\b/i
  },

  // Testing & Security
  {
    category: "testing-security",
    score: 6,
    pattern:
      /\b(tdd|test[-_\s]?driven|unit test|e2e|playwright|vitest|jest|cypress|verif(y|ication)|debug(ging)?|security|firewall|waf|botid|csp|content[-_\s]?security[-_\s]?policy|client[-_\s]?side[-_\s]?security|pentest|vulnerability|audit|fuzz|access[-_\s]?protected)\b/i
  },

  // DevOps & Cloud
  {
    category: "devops-cloud",
    score: 6,
    pattern:
      /\b(deploy(ment)?|ci\/cd|docker|kubernetes|k8s|vercel[-_\s]?(cli|sandbox|services|flags|tracing)|cdn|caching|runtime[-_\s]?cache|domain|dns|otel|opentelemetry|tracing|observability|custom[-_\s]?metrics|env[-_\s]?vars|terraform|github actions|offload[-_\s]?to[-_\s]?sandbox|bootstrap)\b/i
  },

  // Backend & APIs
  {
    category: "backend-api",
    score: 6,
    pattern:
      /\b(backend|api|rest|graphql|postgres|postgresql|mysql|sqlite|redis|database|storage|blob|queue|daemon|schedule|cron|auth(entication)?|oauth|clerk|better[-_\s]?auth|middleware|routing[-_\s]?middleware|vercel[-_\s]?functions|webhook|flags[-_\s]?sdk|connect|serverless)\b/i
  },

  // AI & Agents
  {
    category: "ai-agents",
    score: 5,
    pattern:
      /\b(mcp|model context protocol|ai[-_\s]?sdk|ai[-_\s]?gateway|agent(s|ic)?|subagent|swarm|llm|prompt|rag|embedding|eval(s)?|skill[-_\s]?creator|skill[-_\s]?search|codex|claude|antigravity|openai|gemini|chatgpt|workflow|eve|automation)\b/i
  },

  // Docs & Workflow
  {
    category: "docs-workflow",
    score: 5,
    pattern:
      /\b(pdf|docx|xlsx|pptx|word document|spreadsheet|powerpoint|presentation|slide|markdown|changelog|slack|discord|telegram|chat[-_\s]?sdk|notion|linear|jira|research|writing|document|migrate|conversation|plugin)\b/i
  },

  // Core Development
  {
    category: "development",
    score: 5,
    pattern:
      /\b(code[-_\s]?review|refactor(ing)?|architect(ure)?|planning|brainstorm(ing)?|clean[-_\s]?code|typescript|javascript|python|rust|golang|git[-_\s]?(worktree|branch|commit)|pull request|pr review|cli[-_\s]?creator|superpowers|software engineering|finishing[-_\s]?a[-_\s]?development|subagent[-_\s]?driven[-_\s]?development|executing[-_\s]?plans|writing[-_\s]?plans|performance|optimization)\b/i
  }
];

export function categorizeSkill(input: CategorizeInput): SkillCategory {
  // Check explicit anti-slop signal in repo or name first
  const primaryText = `${input.name} ${input.sourceRef ?? ""} ${(input.tags ?? []).join(" ")} ${input.frontmatterCategory ?? ""}`;
  if (ANTI_SLOP_RE.test(primaryText)) {
    return "anti-slop";
  }

  const fullText = `${primaryText} ${input.description} ${(input.bodyExcerpt ?? "").slice(0, 600)}`;

  const scores = new Map<SkillCategory, number>();
  for (const rule of RULES) {
    // Boost matches found in name/source/tags vs body
    const primaryHit = rule.pattern.test(primaryText);
    const fullHit = primaryHit || rule.pattern.test(fullText);
    if (fullHit) {
      const bonus = primaryHit ? rule.score * 2 : rule.score;
      scores.set(rule.category, (scores.get(rule.category) ?? 0) + bonus);
    }
  }

  let bestCategory: SkillCategory = "development";
  let bestScore = 0;

  for (const [cat, score] of scores.entries()) {
    if (score > bestScore) {
      bestScore = score;
      bestCategory = cat;
    }
  }

  return bestCategory;
}
