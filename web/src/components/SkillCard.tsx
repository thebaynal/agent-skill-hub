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
import { AGENT_META, ALL_AGENTS, type SkillRecord } from "../types";

interface SkillCardProps {
  skill: SkillRecord;
  onInspect: (skill: SkillRecord, initialTab?: "preview" | "edit" | "files" | "diff" | "audit") => void;
  onInstallClick: (skill: SkillRecord) => void;
}

const SOURCE_BADGE: Record<SkillRecord["sourceType"], { label: string; icon: typeof HardDrive; cls: string }> = {
  local: { label: "Local", icon: HardDrive, cls: "bg-slate-800 text-slate-300 border-slate-700" },
  git: { label: "Team Git", icon: FolderGit2, cls: "bg-violet-500/15 text-violet-300 border-violet-500/30" },
  github: { label: "GitHub", icon: Globe, cls: "bg-sky-500/15 text-sky-300 border-sky-500/30" },
  registry: { label: "Registry", icon: Globe, cls: "bg-teal-500/15 text-teal-300 border-teal-500/30" }
};

export function SkillCard({ skill, onInspect, onInstallClick }: SkillCardProps) {
  const src = SOURCE_BADGE[skill.sourceType];
  const SrcIcon = src.icon;

  return (
    <div className="group flex flex-col justify-between rounded-xl border border-slate-800/90 bg-[#11151e] p-4 transition hover:border-indigo-500/50 hover:bg-[#141925]">
      <div>
        <div className="mb-2 flex items-start justify-between gap-2">
          <button
            onClick={() => onInspect(skill, "preview")}
            className="text-left text-base font-semibold text-slate-100 transition group-hover:text-indigo-300"
          >
            {skill.name}
          </button>
          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${src.cls}`}
          >
            <SrcIcon className="h-3 w-3" />
            {src.label}
          </span>
        </div>

        <p className="mb-3 line-clamp-2 text-xs leading-relaxed text-slate-400">{skill.description}</p>

        <div className="mb-3 flex flex-wrap items-center gap-1.5 text-[11px]">
          {skill.syncStatus === "diverged" && (
            <button
              onClick={() => onInspect(skill, "diff")}
              className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 font-medium text-amber-300 hover:bg-amber-500/25"
            >
              <AlertTriangle className="h-3 w-3" />
              Diverged — Diff
            </button>
          )}
          {skill.syncStatus === "synced" && (
            <span className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-medium text-emerald-300">
              <CheckCircle2 className="h-3 w-3" />
              Synced
            </span>
          )}
          {skill.hasScripts && (
            <span className="inline-flex items-center gap-1 rounded border border-slate-700/80 bg-slate-800/70 px-1.5 py-0.5 text-slate-300">
              <FileCode2 className="h-3 w-3 text-rose-400" />
              scripts
            </span>
          )}
          {skill.hasReferences && (
            <span className="inline-flex items-center gap-1 rounded border border-slate-700/80 bg-slate-800/70 px-1.5 py-0.5 text-slate-300">
              <BookOpen className="h-3 w-3 text-sky-400" />
              refs
            </span>
          )}
        </div>
      </div>

      <div className="border-t border-slate-800/80 pt-3">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {ALL_AGENTS.map((agent) => {
              const g = skill.installs.global[agent].installed;
              const w = skill.installs.workspace[agent].installed;
              const active = g || w;
              return (
                <span
                  key={agent}
                  className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                    active
                      ? AGENT_META[agent].badgeClass
                      : "border-slate-800 bg-slate-900/60 text-slate-600"
                  }`}
                  title={
                    active
                      ? `${AGENT_META[agent].label}: ${g ? "Global" : ""}${g && w ? " + " : ""}${w ? "Workspace" : ""}`
                      : `Not installed in ${AGENT_META[agent].label}`
                  }
                >
                  {AGENT_META[agent].short}
                </span>
              );
            })}
          </div>
          <span className="truncate font-mono text-[10px] text-slate-500" title={skill.sourceRef}>
            {skill.sourceType === "local" ? "local" : skill.sourceRef}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => onInspect(skill, "preview")}
            className="flex-1 rounded-lg border border-slate-700/90 bg-slate-800/70 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
          >
            Inspect
          </button>
          <button
            onClick={() => onInspect(skill, "audit")}
            className="rounded-lg border border-slate-700/90 bg-slate-800/70 p-1.5 text-slate-300 transition hover:border-indigo-500/50 hover:text-indigo-300"
            title="Run Trust & Security Audit"
          >
            <ShieldCheck className="h-4 w-4" />
          </button>
          <button
            onClick={() => onInstallClick(skill)}
            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-500"
          >
            <Download className="h-3.5 w-3.5" />
            Install
          </button>
        </div>
      </div>
    </div>
  );
}
