import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  Check,
  Globe,
  Layers,
  Search,
  ShieldCheck,
  Sparkles,
  Terminal,
  X
} from "lucide-react";
import { AntigravityLogo, ClaudeLogo, CodexLogo } from "./AiLogos";

export const ONBOARDING_STORAGE_KEY = "skill-search:onboarding-v1-done";

type TourViewTarget = "overview" | "catalog" | "github" | "sync" | "sources";

interface OnboardingTourModalProps {
  onClose: () => void;
  onNavigate?: (view: TourViewTarget) => void;
}

interface TourStep {
  id: string;
  badge: string;
  title: string;
  summary: string;
  highlights: string[];
  actionLabel: string;
  actionView: TourViewTarget;
  icon: typeof Layers;
}

const STEPS: TourStep[] = [
  {
    id: "hub",
    badge: "Step 1 of 5 • Unified Hub",
    title: "One Local Hub for Claude, Codex & Antigravity",
    summary:
      "skill-search automatically discovers every SKILL.md installed across your machine, private team Git repos, and public GitHub catalogs — without uploading your private skills to any third-party cloud.",
    highlights: [
      "Scans ~/.claude/skills, ~/.codex/skills, ~/.gemini/config/skills, and workspace .agents/skills",
      "Click any AI logo medallion on the General Overview to inspect that agent's installed skills",
      "Use the left icon rail anytime to jump between Overview, Catalog, GitHub Search, Sync Matrix, and Setup"
    ],
    actionLabel: "Stay on Overview",
    actionView: "overview",
    icon: Layers
  },
  {
    id: "categories",
    badge: "Step 2 of 5 • Categorized Catalog",
    title: "Browse by Category — Including Anti-AI Slop",
    summary:
      "Every skill is automatically classified across 8 developer categories so you can find anti-slop guardrails, frontend design rules, TDD workflows, or backend patterns in seconds.",
    highlights: [
      "Press '/' anywhere on the keyboard to jump straight into instant search",
      "Filter by Anti-AI Slop, Core Development, Frontend & UI, Backend & APIs, AI & Agents, Testing & Security, DevOps, or Docs",
      "Click Inspect on any card to preview SKILL.md, browse scripts/references, or edit instructions live"
    ],
    actionLabel: "Open Skill Catalog",
    actionView: "catalog",
    icon: Search
  },
  {
    id: "github",
    badge: "Step 3 of 5 • GitHub-Wide Search",
    title: "Search All of GitHub Directly from Your Local UI",
    summary:
      "Need a skill that isn't in your local catalog yet? Click the Globe icon on the left rail to search public GitHub skill repositories and SKILL.md files live.",
    highlights: [
      "Works immediately with zero setup — probes top matching GitHub skill repos on the fly",
      "Set GITHUB_TOKEN in your environment to unlock 5,000 req/hr + file-level SKILL.md search across all of GitHub",
      "Click 'Track & Index' on any discovered repo to add it permanently to your local catalog"
    ],
    actionLabel: "Try GitHub Global Search",
    actionView: "github",
    icon: Globe
  },
  {
    id: "audit",
    badge: "Step 4 of 5 • Trust & Security Gate",
    title: "Audit Remote Skills Before Installing",
    summary:
      "Community skills can bundle shell scripts and instructions. Before installing any remote skill, skill-search runs a static security scan across SKILL.md, references/, and scripts/.",
    highlights: [
      "Flags prompt injection, invisible Unicode characters, curl | sh pipes, and credential/env exfiltration",
      "High-risk remote skills are blocked by default until you inspect the exact flagged lines and explicitly confirm",
      "Indexing and previewing never execute bundled scripts"
    ],
    actionLabel: "Open Skill Catalog",
    actionView: "catalog",
    icon: ShieldCheck
  },
  {
    id: "sync-mcp",
    badge: "Step 5 of 5 • Sync, Diff & Local MCP",
    title: "Sync Across Agents & Wire Up One Local MCP Server",
    summary:
      "Keep Claude Code, OpenAI Codex, and Google Antigravity aligned with SHA-256 divergence checks, line-by-line diffs, and a single local stdio MCP server so agents load skills only when needed.",
    highlights: [
      "Use Agent Sync Matrix to toggle skills per agent, diff diverged copies, or push updates across all 3 agents",
      "Open Sources & MCP Setup to copy snippets or click Apply Setup (automatic .bak backups before writing)",
      "Re-open this walkthrough anytime via the '?' icon in the top header"
    ],
    actionLabel: "Open Sources & MCP Setup",
    actionView: "sources",
    icon: Terminal
  }
];

export function OnboardingTourModal({ onClose, onNavigate }: OnboardingTourModalProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const step = STEPS[stepIdx];
  const StepIcon = step.icon;
  const isFirst = stepIdx === 0;
  const isLast = stepIdx === STEPS.length - 1;

  function finish(targetView?: TourViewTarget) {
    try {
      localStorage.setItem(ONBOARDING_STORAGE_KEY, "true");
    } catch {
      // ignore storage restrictions
    }
    if (targetView && onNavigate) {
      onNavigate(targetView);
    }
    onClose();
  }

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        finish();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setStepIdx((i) => Math.min(STEPS.length - 1, i + 1));
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setStepIdx((i) => Math.max(0, i - 1));
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="skill-search interactive walkthrough"
      onClick={(e) => {
        if (e.target === e.currentTarget) finish();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#14161a]/45 p-4 backdrop-blur-xs"
    >
      <div className="flex w-full max-w-2xl flex-col overflow-hidden rounded-[26px] border border-white bg-[#f2f3f7] shadow-[0_28px_80px_rgba(15,23,42,0.28)]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-black/[0.06] bg-white/90 px-6 py-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#6e7bf2]/30 bg-[#6e7bf2]/12 px-3 py-1 text-[11px] font-semibold text-[#4956d4]">
            <Sparkles className="h-3.5 w-3.5" />
            {step.badge}
          </div>
          <button
            onClick={() => finish()}
            className="inline-flex items-center gap-1 rounded-xl border border-black/10 bg-white px-2.5 py-1 text-xs font-medium text-[#5c6473] hover:text-[#14161a]"
          >
            Skip tour
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-5 p-6">
          {/* Visual Hero Banner */}
          <div className="flex items-center justify-between gap-4 rounded-2xl border border-white bg-gradient-to-br from-white via-[#f7f8fb] to-[#e9ecf5] p-5 shadow-xs">
            <div className="space-y-1.5">
              <h2 className="text-xl font-bold tracking-tight text-[#14161a]">{step.title}</h2>
              <p className="text-xs leading-relaxed text-[#5c6473]">{step.summary}</p>
            </div>

            <div className="hidden shrink-0 sm:flex">
              {step.id === "hub" ? (
                <div className="flex items-center gap-2 rounded-2xl border border-white bg-[#eceef4] p-2.5 shadow-inner">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white shadow-xs">
                    <ClaudeLogo className="h-6 w-6" />
                  </div>
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white shadow-sm ring-1 ring-[#6e7bf2]/30">
                    <AntigravityLogo className="h-6 w-6" />
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white shadow-xs">
                    <CodexLogo className="h-6 w-6" />
                  </div>
                </div>
              ) : (
                <div
                  className={`flex h-14 w-14 items-center justify-center rounded-2xl border border-white shadow-sm ${
                    step.id === "audit"
                      ? "bg-[#f59e0b]/15 text-[#b45309]"
                      : step.id === "sync-mcp"
                        ? "bg-[#14161a] text-white"
                        : "bg-[#6e7bf2]/15 text-[#4956d4]"
                  }`}
                >
                  {step.id === "sync-mcp" ? (
                    <ArrowRightLeft className="h-6 w-6" />
                  ) : (
                    <StepIcon className="h-6 w-6" />
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Key Takeaways */}
          <div className="space-y-2.5">
            {step.highlights.map((item, idx) => (
              <div
                key={idx}
                className="flex items-start gap-3 rounded-2xl border border-white bg-white/90 px-4 py-3 text-xs text-[#2d3340] shadow-xs"
              >
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#6e7bf2] text-white">
                  <Check className="h-3 w-3" />
                </span>
                <span className="leading-relaxed">{item}</span>
              </div>
            ))}
          </div>

          {/* Step Dots */}
          <div className="flex items-center justify-center gap-2 pt-1">
            {STEPS.map((s, idx) => (
              <button
                key={s.id}
                onClick={() => setStepIdx(idx)}
                aria-label={`Go to step ${idx + 1}`}
                className={`h-2 rounded-full transition-all ${
                  idx === stepIdx ? "w-7 bg-[#6e7bf2]" : "w-2 bg-black/15 hover:bg-black/30"
                }`}
              />
            ))}
          </div>
        </div>

        {/* Footer Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.06] bg-white/90 px-6 py-4">
          <button
            disabled={isFirst}
            onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
            className="inline-flex items-center gap-1.5 rounded-xl border border-black/10 bg-white px-3.5 py-2 text-xs font-semibold text-[#4b5563] hover:text-[#14161a] disabled:opacity-35"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </button>

          <div className="flex items-center gap-2">
            {onNavigate && (
              <button
                onClick={() => finish(step.actionView)}
                className="rounded-xl border border-[#6e7bf2]/30 bg-[#6e7bf2]/10 px-3.5 py-2 text-xs font-semibold text-[#4956d4] hover:bg-[#6e7bf2]/20"
              >
                {step.actionLabel}
              </button>
            )}
            {isLast ? (
              <button
                onClick={() => finish()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#14161a] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2a2f3a]"
              >
                Get Started
                <Check className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                onClick={() => setStepIdx((i) => Math.min(STEPS.length - 1, i + 1))}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#14161a] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2a2f3a]"
              >
                Next
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
