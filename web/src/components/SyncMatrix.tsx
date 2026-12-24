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
      } else {
        const sourceAgent =
          ALL_AGENTS.find((a) => skill.installs[scope][a].installed && !skill.installs[scope][a].readOnly) ??
          ALL_AGENTS.find((a) => skill.installs[scope][a].installed);
        if (sourceAgent) {
          await api.syncSkill({ from: sourceAgent, to: [targetAgent], skillName: skill.name, scope });
        } else {
          await api.installSkill({ id: skill.id, targets: [targetAgent], scope });
        }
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
        `Synced all ${scope} skills from ${AGENT_META[bulkFrom].label} to ${others.map((a) => AGENT_META[a].short).join(" and ")}.`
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
          <span className="text-xs font-semibold text-ink-2">Scope:</span>
          {(["global", "workspace"] as SkillScope[]).map((sc) => (
            <button
              key={sc}
              type="button"
              onClick={() => setScope(sc)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold capitalize whitespace-nowrap transition-colors ${
                scope === sc
                  ? "bg-ink text-on-accent"
                  : "border border-rule bg-surface-raised text-ink-2 hover:text-ink"
              }`}
            >
              {sc}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="bulk-sync-source" className="text-xs text-ink-2">
            Sync all from:
          </label>
          <select
            id="bulk-sync-source"
            value={bulkFrom}
            onChange={(e) => setBulkFrom(e.target.value as AgentId)}
            className="rounded-xl border border-field bg-surface-raised px-3 py-1.5 text-xs font-medium text-ink"
          >
            {ALL_AGENTS.map((a) => (
              <option key={a} value={a}>
                {AGENT_META[a].label}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={busyKey === "bulk"}
            onClick={syncAllFromAgent}
            className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap text-on-accent transition-colors hover:bg-accent-strong"
          >
            <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
            {busyKey === "bulk" ? "Syncing…" : "Sync all to other agents"}
          </button>
        </div>
      </div>

      {visibleSkills.length === 0 ? (
        <div className="ceramic-card rounded-[20px] p-10 text-center text-sm text-ink-2">
          No locally installed skills detected in <span className="font-mono font-semibold text-ink">{scope}</span>{" "}
          scope yet.
        </div>
      ) : (
        <div className="ceramic-card overflow-x-auto rounded-[20px]">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-rule bg-surface-raised/80 text-xs font-semibold text-muted">
                <th className="px-4 py-3.5">Skill</th>
                <th className="px-4 py-3.5">Status</th>
                {ALL_AGENTS.map((agent) => (
                  <th key={agent} className="px-4 py-3.5 text-center">
                    <span className="inline-flex items-center gap-1.5 text-ink">
                      <AgentLogo agent={agent} className="h-4 w-4" />
                      {AGENT_META[agent].short}
                    </span>
                  </th>
                ))}
                <th className="px-4 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule/70">
              {visibleSkills.map((skill) => {
                const installedCount = ALL_AGENTS.filter((a) => skill.installs[scope][a].installed).length;
                return (
                  <tr key={skill.id} className="transition-colors hover:bg-surface-raised/70">
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => onInspect(skill, "preview")}
                        className="font-semibold text-ink transition-colors hover:text-accent-ink"
                      >
                        {skill.name}
                      </button>
                      <p className="max-w-xs truncate text-xs text-muted">{skill.description}</p>
                    </td>
                    <td className="px-4 py-3">
                      {skill.syncStatus === "diverged" ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber/40 bg-amber-soft px-2.5 py-0.5 text-xs font-semibold text-amber-ink">
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                          Diverged
                        </span>
                      ) : skill.syncStatus === "synced" ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-ok/30 bg-ok-soft px-2.5 py-0.5 text-xs font-semibold text-ok-ink">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          Synced
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full border border-rule bg-surface-well px-2.5 py-0.5 text-xs font-medium text-ink-2">
                          Single agent
                        </span>
                      )}
                    </td>

                    {ALL_AGENTS.map((agent) => {
                      const st = skill.installs[scope][agent];
                      const isBusy = busyKey === `${skill.name}:${agent}`;
                      return (
                        <td key={agent} className="px-4 py-3 text-center">
                          <button
                            type="button"
                            disabled={isBusy || st.readOnly}
                            onClick={() => toggleAgent(skill, agent)}
                            title={
                              st.readOnly
                                ? `Read-only (${st.sourceLabel ?? "plugin"})`
                                : st.installed
                                  ? `Remove from ${AGENT_META[agent].label} (hash: ${st.contentHash})`
                                  : `Sync into ${AGENT_META[agent].label}`
                            }
                            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                              st.installed
                                ? st.readOnly
                                  ? "border-rule bg-surface-well text-muted"
                                  : `${AGENT_META[agent].badgeClass} hover:opacity-85`
                                : "border-rule bg-surface-raised text-muted hover:border-accent hover:text-ink"
                            }`}
                          >
                            {isBusy ? (
                              <RefreshCw className="h-3 w-3 animate-spin" aria-hidden="true" />
                            ) : st.readOnly ? (
                              <Lock className="h-3 w-3" aria-hidden="true" />
                            ) : st.installed ? (
                              <Check className="h-3 w-3" aria-hidden="true" />
                            ) : (
                              <Minus className="h-3 w-3" aria-hidden="true" />
                            )}
                            {st.installed ? (
                              <span className="font-mono">{st.contentHash?.slice(0, 6) ?? "On"}</span>
                            ) : (
                              <span>Off</span>
                            )}
                          </button>
                        </td>
                      );
                    })}

                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {installedCount >= 2 && (
                          <button
                            type="button"
                            onClick={() => onInspect(skill, "diff")}
                            className="inline-flex items-center gap-1 rounded-xl border border-rule bg-surface-raised px-2.5 py-1 text-xs font-medium whitespace-nowrap text-ink transition-colors hover:border-accent"
                          >
                            <GitCompare className="h-3.5 w-3.5" aria-hidden="true" />
                            Diff
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onInspect(skill, "edit")}
                          className="inline-flex items-center gap-1 rounded-xl border border-rule bg-surface-raised px-2.5 py-1 text-xs font-medium whitespace-nowrap text-ink transition-colors hover:border-accent"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                          Edit
                        </button>
                        {installedCount < 3 || skill.syncStatus === "diverged" ? (
                          <button
                            type="button"
                            disabled={busyKey === `sync:${skill.name}`}
                            onClick={() => syncRowToAll(skill)}
                            className="rounded-xl bg-ink px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-on-accent transition-colors hover:bg-ink-2"
                          >
                            Sync all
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
