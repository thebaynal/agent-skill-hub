import { useEffect, useState } from "react";
import { AlertOctagon, AlertTriangle, CheckCircle2, Download, ShieldCheck, X } from "lucide-react";
import { api } from "../api";
import { AGENT_META, ALL_AGENTS, type AgentId, type AuditReport, type SkillRecord, type SkillScope } from "../types";
import { AgentLogo } from "./AiLogos";

interface TrustAuditModalProps {
  skill: SkillRecord;
  onClose: () => void;
  onInstalled: () => Promise<void>;
  onNotify: (msg: string, tone?: "ok" | "error") => void;
}

export function TrustAuditModal({ skill, onClose, onInstalled, onNotify }: TrustAuditModalProps) {
  const [audit, setAudit] = useState<AuditReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [installing, setInstalling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [targets, setTargets] = useState<AgentId[]>(["claude", "codex", "antigravity"]);
  const [scope, setScope] = useState<SkillScope>("global");
  const [ackRisk, setAckRisk] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .auditSkill(skill.id)
      .then((report) => {
        if (active) setAudit(report);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [skill.id]);

  function toggleTarget(agent: AgentId) {
    setTargets((prev) => (prev.includes(agent) ? prev.filter((a) => a !== agent) : [...prev, agent]));
  }

  const requiresAck = audit && (audit.riskLevel === "high" || audit.riskLevel === "medium");
  const canInstall = !loading && !installing && targets.length > 0 && (!requiresAck || ackRisk);

  async function handleInstall() {
    setInstalling(true);
    setError(null);
    try {
      const res = await api.installSkill({
        id: skill.id,
        targets,
        scope,
        acknowledgeRisk: ackRisk
      });
      if (res.blockedByAudit) {
        setAudit(res.audit);
        setError("Install blocked by high-risk trust audit. Review findings and confirm below to proceed.");
        return;
      }
      onNotify(`Installed "${skill.name}" into ${targets.map((a) => AGENT_META[a].short).join(", ")} (${scope}).`);
      await onInstalled();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setInstalling(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Pre-install trust review for ${skill.name}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-scrim p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-[24px] border border-rule bg-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-rule bg-surface-raised px-5 py-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-accent" aria-hidden="true" />
            <div>
              <h2 className="text-base font-bold text-ink">Pre-install trust review: {skill.name}</h2>
              <p className="font-mono text-xs text-muted">
                {skill.sourceType} ({skill.sourceRef})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close trust review"
            className="rounded-xl border border-rule bg-surface p-1.5 text-ink-2 transition-colors hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {loading ? (
            <div className="rounded-2xl bg-surface-well p-6 text-center text-sm text-ink-2">
              Inspecting SKILL.md, references, and bundled scripts…
            </div>
          ) : audit ? (
            <div className="space-y-3">
              <div
                className={`flex items-start gap-3 rounded-2xl p-4 ${
                  audit.riskLevel === "high"
                    ? "bg-danger-soft text-danger-ink"
                    : audit.riskLevel === "medium"
                      ? "bg-amber-soft text-amber-ink"
                      : "bg-ok-soft text-ok-ink"
                }`}
              >
                {audit.riskLevel === "high" ? (
                  <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                ) : audit.riskLevel === "medium" ? (
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                )}
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-bold capitalize">
                    <span>Risk level: {audit.riskLevel}</span>
                    <span className="font-mono text-xs">({audit.score}/100)</span>
                  </div>
                  <p className="text-xs">{audit.summary}</p>
                  <p className="font-mono text-[11px]">Inspected: {audit.inspectedFiles.join(", ")}</p>
                </div>
              </div>

              {audit.findings.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-ink-2">Audit findings ({audit.findings.length})</h3>
                  <ul className="divide-y divide-rule rounded-2xl bg-surface-well px-3.5">
                    {audit.findings.map((f, idx) => (
                      <li key={idx} className="py-3 text-xs">
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-ink">
                            {f.file}
                            {f.line ? `:${f.line}` : ""}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${
                              f.severity === "high"
                                ? "bg-danger-soft text-danger-ink"
                                : f.severity === "medium"
                                  ? "bg-amber-soft text-amber-ink"
                                  : "bg-surface text-ink-2"
                            }`}
                          >
                            {f.severity}, {f.category}
                          </span>
                        </div>
                        <p className="text-ink-2">{f.message}</p>
                        {f.snippet && (
                          <pre className="mt-1.5 overflow-x-auto rounded-lg bg-code-bg px-2.5 py-1.5 font-mono text-[11px] text-code-del-ink">
                            {f.snippet}
                          </pre>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : null}

          {error && (
            <div className="rounded-xl bg-danger-soft p-3 text-xs font-medium text-danger-ink">{error}</div>
          )}

          <div className="grid gap-4 rounded-2xl bg-surface-well p-4 sm:grid-cols-2">
            <div>
              <div className="mb-2 text-xs font-bold text-ink">Install into agents</div>
              <div className="space-y-2">
                {ALL_AGENTS.map((agent) => (
                  <label key={agent} className="flex cursor-pointer items-center gap-2 text-xs font-medium text-ink">
                    <input
                      type="checkbox"
                      checked={targets.includes(agent)}
                      onChange={() => toggleTarget(agent)}
                      className="rounded border-field accent-accent"
                    />
                    <AgentLogo agent={agent} className="h-4 w-4" />
                    <span>{AGENT_META[agent].label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-2 text-xs font-bold text-ink">Install scope</div>
              <div className="flex gap-2">
                {(["global", "workspace"] as SkillScope[]).map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => setScope(sc)}
                    className={`flex-1 rounded-xl border px-3 py-2 text-xs font-semibold capitalize transition-colors ${
                      scope === sc
                        ? "border-ink bg-ink text-on-accent"
                        : "border-rule bg-surface-raised text-ink-2 hover:text-ink"
                    }`}
                  >
                    {sc}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[11px] text-muted">
                Global writes to ~/.claude, ~/.codex, and ~/.gemini/config. Workspace writes to the current project.
              </p>
            </div>
          </div>

          {requiresAck && (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-amber/40 bg-amber-soft p-3.5 text-xs font-medium text-amber-ink">
              <input
                type="checkbox"
                checked={ackRisk}
                onChange={(e) => setAckRisk(e.target.checked)}
                className="mt-0.5 rounded border-amber-ink accent-accent"
              />
              <span>
                I have inspected the flagged instructions and scripts above and explicitly trust this skill to be
                installed.
              </span>
            </label>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-rule bg-surface-raised px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-rule bg-surface px-4 py-2 text-xs font-semibold whitespace-nowrap text-ink-2 transition-colors hover:text-ink"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canInstall}
            onClick={handleInstall}
            className="inline-flex items-center gap-1.5 rounded-xl bg-ink px-4 py-2 text-xs font-semibold whitespace-nowrap text-on-accent transition-colors hover:bg-ink-2"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            {installing ? "Installing…" : `Install to ${targets.length} agent(s)`}
          </button>
        </div>
      </div>
    </div>
  );
}
