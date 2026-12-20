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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#14161a]/45 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-[24px] border border-white bg-[#f1f2f6] shadow-2xl">
        <div className="flex items-center justify-between border-b border-black/[0.07] bg-white/90 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-[#6e7bf2]" />
            <div>
              <h2 className="text-base font-bold text-[#14161a]">Pre-Install Trust Review — {skill.name}</h2>
              <p className="font-mono text-xs text-[#6b7280]">
                {skill.sourceType.toUpperCase()} • {skill.sourceRef}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl border border-black/10 bg-white p-1.5 text-[#6b7280] hover:text-[#14161a]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {loading ? (
            <div className="rounded-2xl border border-white bg-white/80 p-6 text-center text-sm text-[#5c6473]">
              Inspecting SKILL.md, references, and bundled scripts...
            </div>
          ) : audit ? (
            <div className="space-y-3">
              <div
                className={`flex items-start gap-3 rounded-2xl border p-4 ${
                  audit.riskLevel === "high"
                    ? "border-rose-500/35 bg-rose-50 text-rose-900"
                    : audit.riskLevel === "medium"
                      ? "border-[#f59e0b]/40 bg-amber-50 text-amber-900"
                      : "border-emerald-600/30 bg-emerald-50 text-emerald-900"
                }`}
              >
                {audit.riskLevel === "high" ? (
                  <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                ) : audit.riskLevel === "medium" ? (
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                ) : (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                )}
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-bold">
                    <span>Risk Level: {audit.riskLevel.toUpperCase()}</span>
                    <span className="font-mono text-xs opacity-80">({audit.score}/100)</span>
                  </div>
                  <p className="text-xs opacity-90">{audit.summary}</p>
                  <p className="font-mono text-[11px] opacity-75">
                    Inspected: {audit.inspectedFiles.join(", ")}
                  </p>
                </div>
              </div>

              {audit.findings.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6b7280]">
                    Audit Findings ({audit.findings.length})
                  </h3>
                  {audit.findings.map((f, idx) => (
                    <div key={idx} className="rounded-xl border border-white bg-white p-3 text-xs shadow-xs">
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-[#14161a]">
                          {f.file}
                          {f.line ? `:${f.line}` : ""}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                            f.severity === "high"
                              ? "bg-rose-100 text-rose-700"
                              : f.severity === "medium"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {f.severity} • {f.category}
                        </span>
                      </div>
                      <p className="text-[#374151]">{f.message}</p>
                      {f.snippet && (
                        <pre className="mt-1.5 overflow-x-auto rounded-lg bg-[#171a22] px-2.5 py-1.5 font-mono text-[11px] text-rose-300">
                          {f.snippet}
                        </pre>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          {error && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-50 p-3 text-xs font-medium text-rose-800">
              {error}
            </div>
          )}

          <div className="grid gap-4 rounded-2xl border border-white bg-white/90 p-4 shadow-xs sm:grid-cols-2">
            <div>
              <label className="mb-2 block text-xs font-bold text-[#14161a]">Install Into Agents</label>
              <div className="space-y-2">
                {ALL_AGENTS.map((agent) => (
                  <label key={agent} className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#14161a]">
                    <input
                      type="checkbox"
                      checked={targets.includes(agent)}
                      onChange={() => toggleTarget(agent)}
                      className="rounded border-black/20"
                    />
                    <AgentLogo agent={agent} className="h-4 w-4" />
                    <span>{AGENT_META[agent].label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-2 block text-xs font-bold text-[#14161a]">Install Scope</label>
              <div className="flex gap-2">
                {(["global", "workspace"] as SkillScope[]).map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => setScope(sc)}
                    className={`flex-1 rounded-xl border px-3 py-2 text-xs font-semibold capitalize ${
                      scope === sc
                        ? "border-[#14161a] bg-[#14161a] text-white"
                        : "border-black/10 bg-[#f4f5f8] text-[#5c6473] hover:text-[#14161a]"
                    }`}
                  >
                    {sc}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[11px] text-[#6b7280]">
                Global writes to ~/.claude, ~/.codex, ~/.gemini/config. Workspace writes to the current project.
              </p>
            </div>
          </div>

          {requiresAck && (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-[#f59e0b]/45 bg-amber-50 p-3.5 text-xs font-medium text-amber-950">
              <input
                type="checkbox"
                checked={ackRisk}
                onChange={(e) => setAckRisk(e.target.checked)}
                className="mt-0.5 rounded border-amber-600"
              />
              <span>
                I have inspected the flagged instructions and scripts above and explicitly trust this skill to be
                installed.
              </span>
            </label>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-black/[0.07] bg-white/85 px-5 py-3.5">
          <button
            onClick={onClose}
            className="rounded-xl border border-black/10 bg-white px-4 py-2 text-xs font-semibold text-[#4b5563] hover:text-[#14161a]"
          >
            Cancel
          </button>
          <button
            disabled={!canInstall}
            onClick={handleInstall}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#14161a] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2a2f3a] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            {installing ? "Installing..." : `Install to ${targets.length} Agent(s)`}
          </button>
        </div>
      </div>
    </div>
  );
}
