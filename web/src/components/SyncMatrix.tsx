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
    <div className="space-y-6">
      {/* Unenclosed view header & scope/bulk bar */}
      <div className="flex flex-col justify-between gap-4 border-b border-rule pb-5 lg:flex-row lg:items-end">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold text-ink sm:text-[28px]">Sync &amp; Diff</h1>
          <p className="text-sm text-muted">
            Compare SHA-256 hashes across Claude Code, OpenAI Codex, and Antigravity, diff diverged copies, or toggle
            installs per agent.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div role="group" aria-label="Install scope" className="inline-flex overflow-hidden rounded-md border border-rule-2">
            {(["global", "workspace"] as SkillScope[]).map((sc) => (
              <button
                key={sc}
                type="button"
                onClick={() => setScope(sc)}
                className={`h-8 px-3 text-xs font-medium capitalize whitespace-nowrap transition-colors ${
                  scope === sc
                    ? "bg-accent-wash text-accent-deep"
                    : "bg-paper text-ink-2 hover:bg-paper-2 hover:text-ink"
                }`}
              >
                {sc}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="bulk-sync-source" className="text-xs text-muted">
              Sync all from
            </label>
            <select
              id="bulk-sync-source"
              value={bulkFrom}
              onChange={(e) => setBulkFrom(e.target.value as AgentId)}
              className="h-8 rounded-md border border-rule-2 bg-key-face px-2.5 text-xs font-medium text-ink"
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
              className="btn-primary inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium whitespace-nowrap"
            >
              <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
              {busyKey === "bulk" ? "Syncing…" : "Sync to others"}
            </button>
          </div>
        </div>
      </div>

      {visibleSkills.length === 0 ? (
        <div className="border-y border-rule py-12 text-center text-sm text-muted">
          No locally installed skills detected in <span className="font-mono font-medium text-ink">{scope}</span> scope
          yet.
        </div>
      ) : (
        <div className="overflow-x-auto border-y border-rule">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-rule text-xs font-medium text-muted">
                <th scope="col" className="py-2.5 pr-4 font-[var(--font-display)] font-medium">
                  Skill
                </th>
                <th scope="col" className="py-2.5 pr-4 font-[var(--font-display)] font-medium">
                  Status
                </th>
                {ALL_AGENTS.map((agent) => (
                  <th
                    key={agent}
                    scope="col"
                    className="py-2.5 px-3 text-center font-[var(--font-display)] font-medium"
                  >
                    <span className="inline-flex items-center gap-1.5 text-ink">
                      <AgentLogo agent={agent} className="h-4 w-4" />
                      {AGENT_META[agent].short}
                    </span>
                  </th>
                ))}
                <th scope="col" className="py-2.5 pl-4 text-right font-[var(--font-display)] font-medium">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {visibleSkills.map((skill) => {
                const installedCount = ALL_AGENTS.filter((a) => skill.installs[scope][a].installed).length;
                return (
                  <tr
                    key={skill.id}
                    className={`transition-colors hover:bg-paper-2/75 ${
                      skill.syncStatus === "diverged" ? "bg-warn-soft/35" : ""
                    }`}
                  >
                    <td className="py-3 pr-4">
                      <button
                        type="button"
                        onClick={() => onInspect(skill, "preview")}
                        className="font-[var(--font-display)] text-[15px] font-medium text-ink transition-colors hover:text-accent-deep"
                      >
                        {skill.name}
                      </button>
                      <p className="max-w-xs truncate text-xs text-muted">{skill.description}</p>
                    </td>
                    <td className="whitespace-nowrap py-3 pr-4">
                      {skill.syncStatus === "diverged" ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-warn-ink">
                          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                          Diverged
                        </span>
                      ) : skill.syncStatus === "synced" ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-ok-ink">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Synced
                        </span>
                      ) : (
                        <span className="text-xs text-muted">Single agent</span>
                      )}
                    </td>

                    {ALL_AGENTS.map((agent) => {
                      const st = skill.installs[scope][agent];
                      const isBusy = busyKey === `${skill.name}:${agent}`;
                      return (
                        <td key={agent} className="px-3 py-3 text-center">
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
                            className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors ${
                              st.installed
                                ? st.readOnly
                                  ? "border-rule bg-paper-2 text-muted"
                                  : "border-accent/35 bg-accent-wash text-accent-deep hover:border-accent"
                                : "border-rule bg-paper text-muted hover:border-rule-2 hover:text-ink"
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

                    <td className="whitespace-nowrap py-3 pl-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {installedCount >= 2 && (
                          <button
                            type="button"
                            onClick={() => onInspect(skill, "diff")}
                            className="btn-secondary inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-xs font-medium whitespace-nowrap"
                          >
                            <GitCompare className="h-3.5 w-3.5" aria-hidden="true" />
                            Diff
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onInspect(skill, "edit")}
                          className="btn-secondary inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-xs font-medium whitespace-nowrap"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                          Edit
                        </button>
                        {installedCount < 3 || skill.syncStatus === "diverged" ? (
                          <button
                            type="button"
                            disabled={busyKey === `sync:${skill.name}`}
                            onClick={() => syncRowToAll(skill)}
                            className="inline-flex h-8 items-center rounded-md border border-graphite bg-graphite px-2.5 text-xs font-medium whitespace-nowrap text-graphite-ink transition-colors hover:bg-graphite-2"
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
