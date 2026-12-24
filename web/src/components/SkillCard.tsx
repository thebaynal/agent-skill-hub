import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Download,
  FileCode2,
  FolderGit2,
  Globe,
  HardDrive,
  ShieldCheck
} from "lucide-react";
import { AGENT_META, ALL_AGENTS, CATEGORY_META, type SkillRecord } from "../types";

interface SkillCardProps {
  skill: SkillRecord;
  onInspect: (skill: SkillRecord, initialTab?: "preview" | "edit" | "files" | "diff" | "audit") => void;
  onInstallClick: (skill: SkillRecord) => void;
}

const SOURCE_BADGE: Record<SkillRecord["sourceType"], { label: string; icon: typeof HardDrive; cls: string }> = {
  local: { label: "Local", icon: HardDrive, cls: "bg-surface-well text-ink-2 border-rule" },
  git: { label: "Team Git", icon: FolderGit2, cls: "bg-accent-soft text-accent-ink border-accent/30" },
  github: { label: "GitHub", icon: Globe, cls: "bg-amber-soft text-amber-ink border-amber/30" },
  registry: { label: "Registry", icon: Globe, cls: "bg-teal-soft text-teal-ink border-teal-ink/25" }
};

export function SkillCard({ skill, onInspect, onInstallClick }: SkillCardProps) {
  const src = SOURCE_BADGE[skill.sourceType];
  const SrcIcon = src.icon;

  return (
    <div className="ceramic-card flex flex-col justify-between rounded-[20px] p-4">
      <div>
        <div className="mb-2 flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => onInspect(skill, "preview")}
            className="text-left text-sm font-bold text-ink transition-colors hover:text-accent-ink"
          >
            {skill.name}
          </button>
          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${src.cls}`}
          >
            <SrcIcon className="h-3 w-3" aria-hidden="true" />
            {src.label}
          </span>
        </div>

        <p className="mb-3 line-clamp-2 text-xs leading-relaxed text-ink-2">{skill.description}</p>

        <div className="mb-3 flex flex-wrap items-center gap-1.5 text-[11px]">
          {skill.category && CATEGORY_META[skill.category] && (
            <span
              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${CATEGORY_META[skill.category].pillClass}`}
            >
              {CATEGORY_META[skill.category].shortLabel}
            </span>
          )}
          {skill.syncStatus === "diverged" && (
            <button
              type="button"
              onClick={() => onInspect(skill, "diff")}
              className="inline-flex items-center gap-1 rounded-full border border-amber/40 bg-amber-soft px-2 py-0.5 font-medium text-amber-ink transition-colors hover:bg-amber/20"
            >
              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
              Diverged: diff
            </button>
          )}
          {skill.syncStatus === "synced" && (
            <span className="inline-flex items-center gap-1 rounded-full border border-ok/30 bg-ok-soft px-2 py-0.5 font-medium text-ok-ink">
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              Synced
            </span>
          )}
          {skill.hasScripts && (
            <span className="inline-flex items-center gap-1 rounded-full border border-rule bg-surface-raised px-2 py-0.5 text-ink-2">
              <FileCode2 className="h-3 w-3 text-amber-ink" aria-hidden="true" />
              scripts
            </span>
          )}
          {skill.hasReferences && (
            <span className="inline-flex items-center gap-1 rounded-full border border-rule bg-surface-raised px-2 py-0.5 text-ink-2">
              <BookOpen className="h-3 w-3 text-accent-ink" aria-hidden="true" />
              refs
            </span>
          )}
        </div>
      </div>

      <div className="border-t border-rule/70 pt-3">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {ALL_AGENTS.map((agent) => {
              const g = skill.installs.global[agent].installed;
              const w = skill.installs.workspace[agent].installed;
              const active = g || w;
              return (
                <span
                  key={agent}
                  className={`rounded-md border px-1.5 py-0.5 text-[11px] font-semibold ${
                    active ? AGENT_META[agent].badgeClass : "border-rule/70 bg-surface-well text-muted"
                  }`}
                >
                  {AGENT_META[agent].short}
                </span>
              );
            })}
          </div>
          <span className="truncate font-mono text-[11px] text-muted" title={skill.sourceRef}>
            {skill.sourceType === "local" ? "local" : skill.sourceRef}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onInspect(skill, "preview")}
            className="flex-1 rounded-xl border border-rule bg-surface-raised px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap text-ink transition-colors hover:bg-surface-well"
          >
            Inspect
          </button>
          <button
            type="button"
            onClick={() => onInspect(skill, "audit")}
            className="rounded-xl border border-rule bg-surface-raised p-1.5 text-ink-2 transition-colors hover:border-accent hover:text-accent-ink"
            title="Run trust and security audit"
            aria-label={`Audit ${skill.name}`}
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onInstallClick(skill)}
            className="inline-flex items-center gap-1 rounded-xl bg-ink px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-on-accent transition-colors hover:bg-ink-2"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Install
          </button>
        </div>
      </div>
    </div>
  );
}
