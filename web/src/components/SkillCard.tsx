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
  local: { label: "Local", icon: HardDrive, cls: "bg-black/[0.05] text-[#374151] border-black/10" },
  git: { label: "Team Git", icon: FolderGit2, cls: "bg-[#6e7bf2]/15 text-[#4956d4] border-[#6e7bf2]/30" },
  github: { label: "GitHub", icon: Globe, cls: "bg-[#f59e0b]/14 text-[#b45309] border-[#f59e0b]/30" },
  registry: { label: "Registry", icon: Globe, cls: "bg-teal-500/15 text-teal-700 border-teal-500/30" }
};

export function SkillCard({ skill, onInspect, onInstallClick }: SkillCardProps) {
  const src = SOURCE_BADGE[skill.sourceType];
  const SrcIcon = src.icon;

  return (
    <div className="ceramic-card group flex flex-col justify-between rounded-[20px] p-4 transition hover:-translate-y-0.5 hover:bg-white">
      <div>
        <div className="mb-2 flex items-start justify-between gap-2">
          <button
            onClick={() => onInspect(skill, "preview")}
            className="text-left text-sm font-bold text-[#14161a] transition group-hover:text-[#4956d4]"
          >
            {skill.name}
          </button>
          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${src.cls}`}
          >
            <SrcIcon className="h-3 w-3" />
            {src.label}
          </span>
        </div>

        <p className="mb-3 line-clamp-2 text-xs leading-relaxed text-[#5c6473]">{skill.description}</p>

        <div className="mb-3 flex flex-wrap items-center gap-1.5 text-[11px]">
          {skill.category && CATEGORY_META[skill.category] && (
            <span
              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${CATEGORY_META[skill.category].pillClass}`}
            >
              {CATEGORY_META[skill.category].shortLabel}
            </span>
          )}
          {skill.syncStatus === "diverged" && (
            <button
              onClick={() => onInspect(skill, "diff")}
              className="inline-flex items-center gap-1 rounded-full border border-[#f59e0b]/40 bg-[#f59e0b]/15 px-2 py-0.5 font-medium text-[#b45309] hover:bg-[#f59e0b]/25"
            >
              <AlertTriangle className="h-3 w-3" />
              Diverged — Diff
            </button>
          )}
          {skill.syncStatus === "synced" && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-600/25 bg-emerald-500/12 px-2 py-0.5 font-medium text-emerald-700">
              <CheckCircle2 className="h-3 w-3" />
              Synced
            </span>
          )}
          {skill.hasScripts && (
            <span className="inline-flex items-center gap-1 rounded-full border border-black/8 bg-white px-2 py-0.5 text-[#374151]">
              <FileCode2 className="h-3 w-3 text-[#d97706]" />
              scripts
            </span>
          )}
          {skill.hasReferences && (
            <span className="inline-flex items-center gap-1 rounded-full border border-black/8 bg-white px-2 py-0.5 text-[#374151]">
              <BookOpen className="h-3 w-3 text-[#6e7bf2]" />
              refs
            </span>
          )}
        </div>
      </div>

      <div className="border-t border-black/[0.06] pt-3">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {ALL_AGENTS.map((agent) => {
              const g = skill.installs.global[agent].installed;
              const w = skill.installs.workspace[agent].installed;
              const active = g || w;
              return (
                <span
                  key={agent}
                  className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${
                    active
                      ? AGENT_META[agent].badgeClass
                      : "border-black/[0.06] bg-black/[0.03] text-[#9ca3af]"
                  }`}
                >
                  {AGENT_META[agent].short}
                </span>
              );
            })}
          </div>
          <span className="truncate font-mono text-[10px] text-[#7c828f]" title={skill.sourceRef}>
            {skill.sourceType === "local" ? "local" : skill.sourceRef}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => onInspect(skill, "preview")}
            className="flex-1 rounded-xl border border-black/10 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#14161a] transition hover:bg-[#f4f5f8]"
          >
            Inspect
          </button>
          <button
            onClick={() => onInspect(skill, "audit")}
            className="rounded-xl border border-black/10 bg-white p-1.5 text-[#4b5563] transition hover:border-[#6e7bf2]/50 hover:text-[#4956d4]"
            title="Run Trust & Security Audit"
          >
            <ShieldCheck className="h-4 w-4" />
          </button>
          <button
            onClick={() => onInstallClick(skill)}
            className="inline-flex items-center gap-1 rounded-xl bg-[#14161a] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#2a2f3a]"
          >
            <Download className="h-3.5 w-3.5" />
            Install
          </button>
        </div>
      </div>
    </div>
  );
}
