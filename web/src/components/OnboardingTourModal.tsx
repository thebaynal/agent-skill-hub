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
  Terminal,
  X
} from "lucide-react";
import { AntigravityLogo, ClaudeLogo, CodexLogo } from "./AiLogos";

export const ONBOARDING_STORAGE_KEY = "skill-search:onboarding-v1-done";

type TourViewTarget = "search" | "github" | "sync" | "sources";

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
    badge: "Step 1 of 5: skill-search",
    title: "One local workbench for Claude, Codex, and Antigravity",
    summary:
      "skill-search indexes every SKILL.md on your machine, in private team Git repos, and in public GitHub catalogs without uploading private skills to a third-party cloud.",
    highlights: [
      "Scans ~/.claude/skills, ~/.codex/skills, ~/.gemini/config/skills, and workspace .agents/skills",
      "Select Claude, Codex, or Antigravity in the top agent strip to filter installed skills immediately",
      "Use the top navigation bar anytime to switch between skill-search, GitHub Live, Sync & Diff, and Sources & MCP"
    ],
    actionLabel: "Open skill-search",
    actionView: "search",
    icon: Layers
  },
  {
    id: "categories",
    badge: "Step 2 of 5: Categorized search",
    title: "Search and filter by category, including Anti-AI Slop",
    summary:
      "Every skill is classified across 8 developer categories so you can locate anti-slop guardrails, frontend design rules, TDD workflows, or backend patterns fast.",
    highlights: [
      "Press / anywhere on the keyboard to focus instant search",
      "Filter by Anti-AI Slop, Core Development, Frontend & UI, Backend & APIs, AI & Agents, Testing & Security, DevOps, or Docs",
      "Select Inspect on any row to preview SKILL.md, browse scripts and references, or edit instructions live"
    ],
    actionLabel: "Browse skills",
    actionView: "search",
    icon: Search
  },
  {
    id: "github",
    badge: "Step 3 of 5: GitHub Live",
    title: "Search all of GitHub from your local UI",
    summary:
      "Need a skill outside your local catalog? Open GitHub Live in the top bar to query public GitHub skill repositories and SKILL.md files on demand.",
    highlights: [
      "Works immediately with zero setup by probing top matching GitHub skill repos on demand",
      "Set GITHUB_TOKEN in your environment for 5,000 req/hr and file-level SKILL.md search across GitHub",
      "Select Track and index on any discovered repo to add it permanently to your local catalog"
    ],
    actionLabel: "Open GitHub Live",
    actionView: "github",
    icon: Globe
  },
  {
    id: "audit",
    badge: "Step 4 of 5: Trust and security gate",
    title: "Audit remote skills before installing",
    summary:
      "Community skills can bundle shell scripts and instructions. Before installing any remote skill, skill-search runs a static security scan across SKILL.md, references/, and scripts/.",
    highlights: [
      "Flags prompt injection, invisible Unicode characters, curl | sh pipes, and credential exfiltration",
      "High-risk remote skills stay blocked until you inspect the flagged lines and explicitly confirm",
      "Indexing and previewing never execute bundled scripts"
    ],
    actionLabel: "Inspect skills",
    actionView: "search",
    icon: ShieldCheck
  },
  {
    id: "sync-mcp",
    badge: "Step 5 of 5: Sync, diff, and local MCP",
    title: "Sync across agents and wire one local MCP server",
    summary:
      "Keep Claude Code, OpenAI Codex, and Google Antigravity aligned with SHA-256 divergence checks, line-by-line diffs, and a single local stdio MCP server.",
    highlights: [
      "Use Sync & Diff to toggle skills per agent, inspect diverged copies, or push updates across all 3 agents",
      "Open Sources & MCP to copy config snippets or apply setup with automatic .bak backups",
      "Re-open this walkthrough anytime from the help button in the top bar"
    ],
    actionLabel: "Open Sources & MCP",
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-scrim p-4 backdrop-blur-xs"
    >
      <div className="flex w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-rule-2 bg-paper shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-rule bg-paper-2 px-6 py-3.5">
          <span className="text-xs font-medium text-accent-deep">{step.badge}</span>
          <button
            type="button"
            onClick={() => finish()}
            className="btn-secondary inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-xs font-medium whitespace-nowrap"
          >
            Skip tour
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-5 p-6">
          <div className="flex items-center justify-between gap-4 border-b border-rule pb-5">
            <div className="min-w-0 space-y-1.5">
              <h2 className="text-xl font-semibold text-ink">{step.title}</h2>
              <p className="text-xs leading-relaxed text-ink-2">{step.summary}</p>
            </div>

            <div className="hidden shrink-0 sm:flex">
              {step.id === "hub" ? (
                <div className="flex items-center gap-2 rounded-md border border-rule bg-paper-2 p-2.5">
                  <ClaudeLogo className="h-6 w-6" />
                  <AntigravityLogo className="h-6 w-6" />
                  <CodexLogo className="h-6 w-6" />
                </div>
              ) : (
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-md border ${
                    step.id === "audit"
                      ? "border-warn/35 bg-warn-soft text-warn-ink"
                      : step.id === "sync-mcp"
                        ? "border-graphite bg-graphite text-graphite-ink"
                        : "border-accent/35 bg-accent-wash text-accent-deep"
                  }`}
                >
                  {step.id === "sync-mcp" ? (
                    <ArrowRightLeft className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <StepIcon className="h-5 w-5" aria-hidden="true" />
                  )}
                </div>
              )}
            </div>
          </div>

          <ul className="divide-y divide-rule">
            {step.highlights.map((item, idx) => (
              <li key={idx} className="flex items-start gap-3 py-3 text-xs text-ink-2 first:pt-0 last:pb-0">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                <span className="leading-relaxed">{item}</span>
              </li>
            ))}
          </ul>

          {/* Uniform step indicators */}
          <div className="flex items-center justify-center gap-2 pt-1">
            {STEPS.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStepIdx(idx)}
                aria-label={`Go to step ${idx + 1}`}
                aria-current={idx === stepIdx ? "step" : undefined}
                className={`h-2 w-2 rounded-xs transition-colors ${
                  idx === stepIdx ? "bg-accent" : "bg-rule-2 hover:bg-muted"
                }`}
              />
            ))}
          </div>
        </div>

        {/* Footer Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rule bg-paper-2 px-6 py-3.5">
          <button
            type="button"
            disabled={isFirst}
            onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
            className="btn-secondary inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back
          </button>

          <div className="flex items-center gap-2">
            {onNavigate && (
              <button
                type="button"
                onClick={() => finish(step.actionView)}
                className="btn-secondary inline-flex h-8 items-center rounded-md px-3 text-xs font-medium whitespace-nowrap text-accent-deep"
              >
                {step.actionLabel}
              </button>
            )}
            {isLast ? (
              <button
                type="button"
                onClick={() => finish()}
                className="btn-primary inline-flex h-8 items-center gap-1.5 rounded-md px-4 text-xs font-medium whitespace-nowrap"
              >
                Finish walkthrough
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.min(STEPS.length - 1, i + 1))}
                className="btn-primary inline-flex h-8 items-center gap-1.5 rounded-md px-4 text-xs font-medium whitespace-nowrap"
              >
                Next
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
