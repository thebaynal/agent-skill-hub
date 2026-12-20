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
        const sourceAgent = ALL_AGENTS.find((a) => skill.installs[scope][a].installed && !skill.installs[scope][a].readOnly)
          ?? ALL_AGENTS.find((a) => skill.installs[scope][a].installed);
        if (sourceAgent) {
          await api.syncSkill({
            from: sourceAgent,
            to: [targetAgent],
            skillName: skill.name,
            scope
          });
        } else {
          await api.installSkill({
            id: skill.id,
            targets: [targetAgent],
            scope
          });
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
    const sourceAgent = ALL_AGENTS.find((a) => skill.installs[scope][a].installed && !skill.installs[scope][a].readOnly);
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
      onNotify(`Synced all ${scope} skills from ${AGENT_META[bulkFrom].label} to ${others.map((a) => AGENT_META[a].short).join(" & ")}.`);
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#11151e] p-4">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-slate-400">Scope:</span>
          {(["global", "workspace"] as SkillScope[]).map((sc) => (
            <button
              key={sc}
              onClick={() => setScope(sc)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition ${
                scope === sc
                  ? "bg-indigo-600 text-white"
                  : "border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
              }`}
            >
              {sc}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-400">Sync all from:</span>
          <select
            value={bulkFrom}
            onChange={(e) => setBulkFrom(e.target.value as AgentId)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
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
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-500 disabled:opacity-50"
          >
            <ArrowRightLeft className="h-3.5 w-3.5" />
            {busyKey === "bulk" ? "Syncing..." : "Sync All to Other Agents"}
          </button>
        </div>
      </div>

      {visibleSkills.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-[#11151e]/60 p-10 text-center text-sm text-slate-400">
          No locally installed skills detected in <span className="font-mono text-slate-200">{scope}</span> scope yet.
          Install a skill from the Search Catalog or switch between Global / Workspace scope.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#11151e]">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-900/70 text-xs uppercase tracking-wider text-slate-400">
                <th className="px-4 py-3">Skill</th>
                <th className="px-4 py-3">Status</th>
                {ALL_AGENTS.map((agent) => (
                  <th key={agent} className="px-4 py-3 text-center">
                    <span className={AGENT_META[agent].colorClass}>{AGENT_META[agent].label}</span>
                  </th>
                ))}
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {visibleSkills.map((skill) => {
                const installedCount = ALL_AGENTS.filter((a) => skill.installs[scope][a].installed).length;
                return (
                  <tr key={skill.id} className="transition hover:bg-slate-800/30">
                    <td className="px-4 py-3">
                      <button
                        onClick={() => onInspect(skill, "preview")}
                        className="font-medium text-slate-100 hover:text-indigo-300"
                      >
                        {skill.name}
                      </button>
                      <p className="max-w-xs truncate text-xs text-slate-500">{skill.description}</p>
                    </td>
                    <td className="px-4 py-3">
                      {skill.syncStatus === "diverged" ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-300">
                          <AlertTriangle className="h-3 w-3" />
                          Diverged
                        </span>
                      ) : skill.syncStatus === "synced" ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" />
                          Synced
                        </span>
                      ) : (
                        <span className="inline-flex rounded-md border border-slate-700 bg-slate-800/80 px-2 py-0.5 text-xs text-slate-400">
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
                                  ? `Click to remove from ${AGENT_META[agent].label} (hash: ${st.contentHash})`
                                  : `Click to sync into ${AGENT_META[agent].label}`
                            }
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                              st.installed
                                ? st.readOnly
                                  ? "cursor-not-allowed border-slate-700 bg-slate-800/70 text-slate-400"
                                  : `${AGENT_META[agent].badgeClass} hover:opacity-80`
                                : "border-slate-800 bg-slate-900/60 text-slate-500 hover:border-indigo-500/50 hover:text-slate-200"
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
                            {st.installed ? (st.contentHash?.slice(0, 6) ?? "Installed") : "Off"}
                          </button>
                        </td>
                      );
                    })}

                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {installedCount >= 2 && (
                          <button
                            onClick={() => onInspect(skill, "diff")}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-200 hover:border-indigo-500/50 hover:text-indigo-300"
                          >
                            <GitCompare className="h-3.5 w-3.5" />
                            Diff
                          </button>
                        )}
                        <button
                          onClick={() => onInspect(skill, "edit")}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-200 hover:border-indigo-500/50 hover:text-indigo-300"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        {installedCount < 3 || skill.syncStatus === "diverged" ? (
                          <button
                            disabled={busyKey === `sync:${skill.name}`}
                            onClick={() => syncRowToAll(skill)}
                            className="rounded-lg bg-indigo-600/90 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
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
