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
    badge: "Step 1 of 5: Unified hub",
    title: "One local hub for Claude, Codex, and Antigravity",
    summary:
      "skill-search discovers every SKILL.md installed on your machine, in private team Git repos, and in public GitHub catalogs, without uploading private skills to a third-party cloud.",
    highlights: [
      "Scans ~/.claude/skills, ~/.codex/skills, ~/.gemini/config/skills, and workspace .agents/skills",
      "Select any AI logo medallion on the General overview to inspect that agent’s installed skills",
      "Use the left icon rail anytime to switch between Overview, Catalog, GitHub Search, Sync Matrix, and Setup"
    ],
    actionLabel: "Stay on overview",
    actionView: "overview",
    icon: Layers
  },
  {
    id: "categories",
    badge: "Step 2 of 5: Categorized catalog",
    title: "Browse by category, including Anti-AI Slop",
    summary:
      "Every skill is classified across 8 developer categories so you can find anti-slop guardrails, frontend design rules, TDD workflows, or backend patterns quickly.",
    highlights: [
      "Press / anywhere on the keyboard to focus instant search",
      "Filter by Anti-AI Slop, Core Development, Frontend & UI, Backend & APIs, AI & Agents, Testing & Security, DevOps, or Docs",
      "Select Inspect on any card to preview SKILL.md, browse scripts and references, or edit instructions live"
    ],
    actionLabel: "Open skill catalog",
    actionView: "catalog",
    icon: Search
  },
  {
    id: "github",
    badge: "Step 3 of 5: GitHub-wide search",
    title: "Search all of GitHub from your local UI",
    summary:
      "Need a skill outside your local catalog? Open the Globe icon on the left rail to search public GitHub skill repositories and SKILL.md files live.",
    highlights: [
      "Works immediately with zero setup by probing top matching GitHub skill repos on demand",
      "Set GITHUB_TOKEN in your environment for 5,000 req/hr and file-level SKILL.md search across GitHub",
      "Select Track and index on any discovered repo to add it permanently to your local catalog"
    ],
    actionLabel: "Open GitHub search",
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
    actionLabel: "Open skill catalog",
    actionView: "catalog",
    icon: ShieldCheck
  },
  {
    id: "sync-mcp",
    badge: "Step 5 of 5: Sync, diff, and local MCP",
    title: "Sync across agents and wire one local MCP server",
    summary:
      "Keep Claude Code, OpenAI Codex, and Google Antigravity aligned with SHA-256 divergence checks, line-by-line diffs, and a single local stdio MCP server.",
    highlights: [
      "Use Agent sync matrix to toggle skills per agent, diff diverged copies, or sync updates across all 3 agents",
      "Open Sources and MCP to copy config snippets or apply setup with automatic .bak backups",
      "Re-open this walkthrough anytime from the help button in the top header"
    ],
    actionLabel: "Open sources and MCP",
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
      <div className="flex w-full max-w-2xl flex-col overflow-hidden rounded-[24px] border border-rule bg-surface shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-rule bg-surface-raised px-6 py-4">
          <div className="inline-flex items-center gap-2 rounded-full bg-accent-soft px-3 py-1 text-[11px] font-semibold text-accent-ink">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            {step.badge}
          </div>
          <button
            type="button"
            onClick={() => finish()}
            className="inline-flex items-center gap-1 rounded-xl border border-rule bg-surface px-2.5 py-1 text-xs font-medium whitespace-nowrap text-ink-2 transition-colors hover:text-ink"
          >
            Skip tour
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Body (flat surface hierarchy: tinted well + hairline list, zero nested cards) */}
        <div className="space-y-5 p-6">
          <div className="flex items-center justify-between gap-4 rounded-2xl bg-surface-well p-5">
            <div className="min-w-0 space-y-1.5">
              <h2 className="text-xl font-bold tracking-tight text-ink">{step.title}</h2>
              <p className="text-xs leading-relaxed text-ink-2">{step.summary}</p>
            </div>

            <div className="hidden shrink-0 sm:flex">
              {step.id === "hub" ? (
                <div className="flex items-center gap-2 rounded-2xl bg-surface p-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-raised">
                    <ClaudeLogo className="h-6 w-6" />
                  </div>
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-surface-raised">
                    <AntigravityLogo className="h-6 w-6" />
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-raised">
                    <CodexLogo className="h-6 w-6" />
                  </div>
                </div>
              ) : (
                <div
                  className={`flex h-14 w-14 items-center justify-center rounded-2xl ${
                    step.id === "audit"
                      ? "bg-amber-soft text-amber-ink"
                      : step.id === "sync-mcp"
                        ? "bg-ink text-on-accent"
                        : "bg-accent-soft text-accent-ink"
                  }`}
                >
                  {step.id === "sync-mcp" ? (
                    <ArrowRightLeft className="h-6 w-6" aria-hidden="true" />
                  ) : (
                    <StepIcon className="h-6 w-6" aria-hidden="true" />
                  )}
                </div>
              )}
            </div>
          </div>

          <ul className="divide-y divide-rule/80">
            {step.highlights.map((item, idx) => (
              <li key={idx} className="flex items-start gap-3 py-3 text-xs text-ink-2 first:pt-1 last:pb-1">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent">
                  <Check className="h-3 w-3" aria-hidden="true" />
                </span>
                <span className="leading-relaxed">{item}</span>
              </li>
            ))}
          </ul>

          {/* Uniform step indicators (no width animation) */}
          <div className="flex items-center justify-center gap-2 pt-1">
            {STEPS.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStepIdx(idx)}
                aria-label={`Go to step ${idx + 1}`}
                aria-current={idx === stepIdx ? "step" : undefined}
                className={`h-2.5 w-2.5 rounded-full transition-colors ${
                  idx === stepIdx ? "bg-accent" : "bg-rule hover:bg-muted"
                }`}
              />
            ))}
          </div>
        </div>

        {/* Footer Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rule bg-surface-raised px-6 py-4">
          <button
            type="button"
            disabled={isFirst}
            onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rule bg-surface px-3.5 py-2 text-xs font-semibold whitespace-nowrap text-ink-2 transition-colors hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back
          </button>

          <div className="flex items-center gap-2">
            {onNavigate && (
              <button
                type="button"
                onClick={() => finish(step.actionView)}
                className="rounded-xl border border-accent/35 bg-accent-soft px-3.5 py-2 text-xs font-semibold whitespace-nowrap text-accent-ink transition-colors hover:bg-accent/20"
              >
                {step.actionLabel}
              </button>
            )}
            {isLast ? (
              <button
                type="button"
                onClick={() => finish()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-ink px-4 py-2 text-xs font-semibold whitespace-nowrap text-on-accent transition-colors hover:bg-ink-2"
              >
                Finish walkthrough
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.min(STEPS.length - 1, i + 1))}
                className="inline-flex items-center gap-1.5 rounded-xl bg-ink px-4 py-2 text-xs font-semibold whitespace-nowrap text-on-accent transition-colors hover:bg-ink-2"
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
