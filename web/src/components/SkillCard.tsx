import {
  AlertTriangle,
  BookOpen,
  Check,
  Download,
  FileCode2,
  ShieldCheck
} from "lucide-react";
import { AGENT_META, ALL_AGENTS, CATEGORY_META, type SkillRecord } from "../types";

interface SkillCardProps {
  skill: SkillRecord;
  onInspect: (skill: SkillRecord, initialTab?: "preview" | "edit" | "files" | "diff" | "audit") => void;
  onInstallClick: (skill: SkillRecord) => void;
}

const SOURCE_LABELS: Record<SkillRecord["sourceType"], string> = {
  local: "Local",
  git: "Team Git",
  github: "GitHub",
  registry: "Registry"
};

export function SkillCard({ skill, onInspect, onInstallClick }: SkillCardProps) {
  const catMeta = skill.category ? CATEGORY_META[skill.category] : undefined;

  return (
    <div className="flex flex-col justify-between rounded-md border border-rule bg-paper p-4 transition-colors hover:border-rule-2">
      <div>
        <div className="mb-1.5 flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => onInspect(skill, "preview")}
            className="text-left font-[var(--font-display)] text-[15px] font-medium text-ink transition-colors hover:text-accent-deep"
          >
            {skill.name}
          </button>
          <span className="shrink-0 font-mono text-[11px] text-muted">{SOURCE_LABELS[skill.sourceType]}</span>
        </div>

        <p className="mb-3 line-clamp-2 text-xs leading-relaxed text-ink-2">{skill.description}</p>

        <div className="mb-3 flex flex-wrap items-center gap-1.5 text-[11px]">
          {catMeta && (
            <span className={`inline-flex items-center rounded-sm border px-1.5 py-0.5 font-medium ${catMeta.tagClass}`}>
              {catMeta.shortLabel}
            </span>
          )}
          {skill.syncStatus === "diverged" && (
            <button
              type="button"
              onClick={() => onInspect(skill, "diff")}
              className="inline-flex items-center gap-1 rounded-sm bg-warn-soft px-1.5 py-0.5 font-medium text-warn-ink hover:underline"
            >
              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
              Diverged
            </button>
          )}
          {skill.hasScripts && (
            <span className="inline-flex items-center gap-1 font-mono text-muted">
              <FileCode2 className="h-3 w-3 text-ink-2" aria-hidden="true" />
              scripts
            </span>
          )}
          {skill.hasReferences && (
            <span className="inline-flex items-center gap-1 font-mono text-muted">
              <BookOpen className="h-3 w-3 text-ink-2" aria-hidden="true" />
              refs
            </span>
          )}
        </div>
      </div>

      <div className="border-t border-rule pt-3">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1">
            {ALL_AGENTS.map((agent) => {
              const active = skill.installs.global[agent].installed || skill.installs.workspace[agent].installed;
              return (
                <span
                  key={agent}
                  className={`inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[11px] font-medium ${
                    active ? AGENT_META[agent].activeClass : "border-rule bg-paper text-muted"
                  }`}
                >
                  {active ? <Check className="h-2.5 w-2.5" aria-hidden="true" /> : null}
                  {AGENT_META[agent].short}
                </span>
              );
            })}
          </div>
          <span className="truncate font-mono text-[11px] text-muted" title={skill.sourceRef}>
            {skill.sourceType === "local" ? "local" : skill.sourceRef}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onInspect(skill, "preview")}
            className="btn-secondary h-8 flex-1 rounded-md px-2.5 text-xs font-medium whitespace-nowrap"
          >
            Inspect
          </button>
          <button
            type="button"
            onClick={() => onInspect(skill, "audit")}
            className="btn-secondary flex h-8 w-8 items-center justify-center rounded-md text-ink-2 hover:text-accent-deep"
            title="Run trust and security audit"
            aria-label={`Audit ${skill.name}`}
          >
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onInstallClick(skill)}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-graphite bg-graphite px-3 text-xs font-medium whitespace-nowrap text-graphite-ink transition-colors hover:bg-graphite-2"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Install
          </button>
        </div>
      </div>
    </div>
  );
}
