import { useState } from "react";
import {
  AlertTriangle,
  ArrowRightLeft,
  Check,
  CheckCircle2,
  Edit3,
  GitCompare,
  Lock,
  Minus,
  RefreshCw
} from "lucide-react";
import { api } from "../api";
import { AGENT_META, ALL_AGENTS, type AgentId, type SkillRecord, type SkillScope } from "../types";
import { AgentLogo } from "./AiLogos";

interface SyncMatrixProps {
  skills: SkillRecord[];
  onRefresh: () => Promise<void>;
  onInspect: (skill: SkillRecord, tab: "preview" | "edit" | "diff" | "audit") => void;
  onNotify: (msg: string, tone?: "ok" | "error") => void;
}

export function SyncMatrix({ skills, onRefresh, onInspect, onNotify }: SyncMatrixProps) {
  const [scope, setScope] = useState<SkillScope>("global");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [bulkFrom, setBulkFrom] = useState<AgentId>("claude");

  const localSkills = skills.filter((s) => s.sourceType === "local");
  const visibleSkills = localSkills.filter((s) =>
    ALL_AGENTS.some((agent) => s.installs[scope][agent].installed)
  );

  async function toggleAgent(skill: SkillRecord, targetAgent: AgentId) {
    const state = skill.installs[scope][targetAgent];
    if (state.readOnly) {
      onNotify(`${skill.name} is plugin-managed (read-only) in ${AGENT_META[targetAgent].label}.`, "error");
      return;
    }

    const key = `${skill.name}:${targetAgent}`;
    setBusyKey(key);
    try {
      if (state.installed) {
        await api.uninstallSkill(skill.name, [targetAgent], scope);
        onNotify(`Removed "${skill.name}" from ${AGENT_META[targetAgent].label} (${scope}).`);
      } else {
        const sourceAgent =
          ALL_AGENTS.find((a) => skill.installs[scope][a].installed && !skill.installs[scope][a].readOnly) ??
          ALL_AGENTS.find((a) => skill.installs[scope][a].installed);
        if (sourceAgent) {
          await api.syncSkill({ from: sourceAgent, to: [targetAgent], skillName: skill.name, scope });
        } else {
          await api.installSkill({ id: skill.id, targets: [targetAgent], scope });
        }
        onNotify(`Synced "${skill.name}" to ${AGENT_META[targetAgent].label} (${scope}).`);
      }
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setBusyKey(null);
    }
  }

  async function syncRowToAll(skill: SkillRecord) {
    const sourceAgent = ALL_AGENTS.find(
      (a) => skill.installs[scope][a].installed && !skill.installs[scope][a].readOnly
    );
    if (!sourceAgent) {
      onNotify(`No writable copy of "${skill.name}" found in ${scope} scope.`, "error");
      return;
    }
    const others = ALL_AGENTS.filter((a) => a !== sourceAgent);
    setBusyKey(`sync:${skill.name}`);
    try {
      await api.syncSkill({ from: sourceAgent, to: others, skillName: skill.name, scope });
      onNotify(`Synced "${skill.name}" from ${AGENT_META[sourceAgent].label} to all agents.`);
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setBusyKey(null);
    }
  }

  async function syncAllFromAgent() {
    const others = ALL_AGENTS.filter((a) => a !== bulkFrom);
    setBusyKey("bulk");
    try {
      await api.syncSkill({ from: bulkFrom, to: others, scope });
      onNotify(
        `Synced all ${scope} skills from ${AGENT_META[bulkFrom].label} to ${others.map((a) => AGENT_META[a].short).join(" & ")}.`
      );
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="ceramic-card flex flex-wrap items-center justify-between gap-3 rounded-[20px] p-4">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-[#5c6473]">Scope:</span>
          {(["global", "workspace"] as SkillScope[]).map((sc) => (
            <button
              key={sc}
              onClick={() => setScope(sc)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold capitalize transition ${
                scope === sc
                  ? "bg-[#14161a] text-white shadow-xs"
                  : "border border-black/10 bg-white text-[#4b5563] hover:text-[#14161a]"
              }`}
            >
              {sc}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-[#5c6473]">Sync all from:</span>
          <select
            value={bulkFrom}
            onChange={(e) => setBulkFrom(e.target.value as AgentId)}
            className="rounded-xl border border-black/10 bg-white px-3 py-1.5 text-xs font-medium text-[#14161a]"
          >
            {ALL_AGENTS.map((a) => (
              <option key={a} value={a}>
                {AGENT_META[a].label}
              </option>
            ))}
          </select>
          <button
            disabled={busyKey === "bulk"}
            onClick={syncAllFromAgent}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#6e7bf2] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#5865e8] disabled:opacity-50"
          >
            <ArrowRightLeft className="h-3.5 w-3.5" />
            {busyKey === "bulk" ? "Syncing..." : "Sync All to Other Agents"}
          </button>
        </div>
      </div>

      {visibleSkills.length === 0 ? (
        <div className="ceramic-card rounded-[20px] p-10 text-center text-sm text-[#5c6473]">
          No locally installed skills detected in <span className="font-mono font-semibold text-[#14161a]">{scope}</span>{" "}
          scope yet.
        </div>
      ) : (
        <div className="ceramic-card overflow-x-auto rounded-[20px]">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-black/[0.06] bg-white/60 text-[11px] font-semibold uppercase tracking-wider text-[#6b7280]">
                <th className="px-4 py-3.5">Skill</th>
                <th className="px-4 py-3.5">Status</th>
                {ALL_AGENTS.map((agent) => (
                  <th key={agent} className="px-4 py-3.5 text-center">
                    <span className="inline-flex items-center gap-1.5 text-[#14161a]">
                      <AgentLogo agent={agent} className="h-4 w-4" />
                      {AGENT_META[agent].short}
                    </span>
                  </th>
                ))}
                <th className="px-4 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.05]">
              {visibleSkills.map((skill) => {
                const installedCount = ALL_AGENTS.filter((a) => skill.installs[scope][a].installed).length;
                return (
                  <tr key={skill.id} className="transition hover:bg-white/70">
                    <td className="px-4 py-3">
                      <button
                        onClick={() => onInspect(skill, "preview")}
                        className="font-semibold text-[#14161a] hover:text-[#4956d4]"
                      >
                        {skill.name}
                      </button>
                      <p className="max-w-xs truncate text-xs text-[#6b7280]">{skill.description}</p>
                    </td>
                    <td className="px-4 py-3">
                      {skill.syncStatus === "diverged" ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#f59e0b]/40 bg-[#f59e0b]/15 px-2.5 py-0.5 text-xs font-semibold text-[#b45309]">
                          <AlertTriangle className="h-3 w-3" />
                          Diverged
                        </span>
                      ) : skill.syncStatus === "synced" ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-600/25 bg-emerald-500/12 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3 w-3" />
                          Synced
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full border border-black/10 bg-black/[0.04] px-2.5 py-0.5 text-xs font-medium text-[#5c6473]">
                          Single Agent
                        </span>
                      )}
                    </td>

                    {ALL_AGENTS.map((agent) => {
                      const st = skill.installs[scope][agent];
                      const isBusy = busyKey === `${skill.name}:${agent}`;
                      return (
                        <td key={agent} className="px-4 py-3 text-center">
                          <button
                            disabled={isBusy || st.readOnly}
                            onClick={() => toggleAgent(skill, agent)}
                            title={
                              st.readOnly
                                ? `Read-only (${st.sourceLabel ?? "plugin"})`
                                : st.installed
                                  ? `Remove from ${AGENT_META[agent].label} (hash: ${st.contentHash})`
                                  : `Sync into ${AGENT_META[agent].label}`
                            }
                            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 font-mono text-[11px] font-semibold transition ${
                              st.installed
                                ? st.readOnly
                                  ? "cursor-not-allowed border-black/10 bg-black/[0.04] text-[#6b7280]"
                                  : `${AGENT_META[agent].badgeClass} hover:opacity-80`
                                : "border-black/10 bg-white text-[#9ca3af] hover:border-[#6e7bf2] hover:text-[#14161a]"
                            }`}
                          >
                            {isBusy ? (
                              <RefreshCw className="h-3 w-3 animate-spin" />
                            ) : st.readOnly ? (
                              <Lock className="h-3 w-3" />
                            ) : st.installed ? (
                              <Check className="h-3 w-3" />
                            ) : (
                              <Minus className="h-3 w-3" />
                            )}
                            {st.installed ? (st.contentHash?.slice(0, 6) ?? "On") : "Off"}
                          </button>
                        </td>
                      );
                    })}

                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {installedCount >= 2 && (
                          <button
                            onClick={() => onInspect(skill, "diff")}
                            className="inline-flex items-center gap-1 rounded-xl border border-black/10 bg-white px-2.5 py-1 text-xs font-medium text-[#14161a] hover:border-[#6e7bf2]"
                          >
                            <GitCompare className="h-3.5 w-3.5" />
                            Diff
                          </button>
                        )}
                        <button
                          onClick={() => onInspect(skill, "edit")}
                          className="inline-flex items-center gap-1 rounded-xl border border-black/10 bg-white px-2.5 py-1 text-xs font-medium text-[#14161a] hover:border-[#6e7bf2]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        {installedCount < 3 || skill.syncStatus === "diverged" ? (
                          <button
                            disabled={busyKey === `sync:${skill.name}`}
                            onClick={() => syncRowToAll(skill)}
                            className="rounded-xl bg-[#14161a] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#2a2f3a] disabled:opacity-50"
                          >
                            Sync All
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
