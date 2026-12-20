import { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, RefreshCw } from "lucide-react";
import { api } from "../api";
import { AGENT_META, ALL_AGENTS, type AgentId, type SkillDiffResult, type SkillScope } from "../types";

interface SkillDiffViewProps {
  skillName: string;
  initialFrom?: AgentId;
  initialTo?: AgentId;
  initialScope?: SkillScope;
  onSynced: () => Promise<void>;
  onNotify: (msg: string, tone?: "ok" | "error") => void;
}

export function SkillDiffView({
  skillName,
  initialFrom = "claude",
  initialTo = "antigravity",
  initialScope = "global",
  onSynced,
  onNotify
}: SkillDiffViewProps) {
  const [fromAgent, setFromAgent] = useState<AgentId>(initialFrom);
  const [toAgent, setToAgent] = useState<AgentId>(initialTo);
  const [scope, setScope] = useState<SkillScope>(initialScope);
  const [diff, setDiff] = useState<SkillDiffResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);

  async function loadDiff() {
    if (fromAgent === toAgent) {
      setError("Choose two different agents to compare.");
      setDiff(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.diffSkill(skillName, fromAgent, toAgent, scope);
      setDiff(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setDiff(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadDiff();
  }, [skillName, fromAgent, toAgent, scope]);

  async function pushLeftToRight() {
    setSyncing(true);
    try {
      await api.syncSkill({ from: fromAgent, to: [toAgent], skillName, scope });
      onNotify(`Synced "${skillName}" from ${AGENT_META[fromAgent].label} → ${AGENT_META[toAgent].label}.`);
      await onSynced();
      await loadDiff();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/70 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={fromAgent}
            onChange={(e) => setFromAgent(e.target.value as AgentId)}
            className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-200"
          >
            {ALL_AGENTS.map((a) => (
              <option key={a} value={a}>
                {AGENT_META[a].label}
              </option>
            ))}
          </select>
          <span className="text-xs text-slate-500">vs</span>
          <select
            value={toAgent}
            onChange={(e) => setToAgent(e.target.value as AgentId)}
            className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-200"
          >
            {ALL_AGENTS.map((a) => (
              <option key={a} value={a}>
                {AGENT_META[a].label}
              </option>
            ))}
          </select>
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value as SkillScope)}
            className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-200"
          >
            <option value="global">Global</option>
            <option value="workspace">Workspace</option>
          </select>
        </div>

        <button
          disabled={syncing || !diff || diff.identical}
          onClick={pushLeftToRight}
          className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-40"
        >
          {syncing ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <ArrowRight className="h-3.5 w-3.5" />}
          Push {AGENT_META[fromAgent].short} → {AGENT_META[toAgent].short}
        </button>
      </div>

      {loading && <div className="text-xs text-slate-400">Computing diff...</div>}
      {error && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-300">
          {error}
        </div>
      )}

      {diff && diff.identical && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-emerald-300">
          <CheckCircle2 className="h-4 w-4" />
          All {diff.files.length} file(s) are byte-for-byte identical between {AGENT_META[fromAgent].label} and{" "}
          {AGENT_META[toAgent].label}.
        </div>
      )}

      {diff && !diff.identical && (
        <div className="space-y-3">
          {diff.files.map((file) => (
            <div key={file.file} className="overflow-hidden rounded-lg border border-slate-800 bg-[#0d111a]">
              <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/80 px-3 py-2 text-xs">
                <span className="font-mono text-slate-200">{file.file}</span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                    file.status === "modified"
                      ? "bg-amber-500/20 text-amber-300"
                      : file.status === "added"
                        ? "bg-emerald-500/20 text-emerald-300"
                        : file.status === "removed"
                          ? "bg-rose-500/20 text-rose-300"
                          : "bg-slate-800 text-slate-400"
                  }`}
                >
                  {file.status}
                </span>
              </div>
              {file.patch && (
                <pre className="overflow-x-auto p-3 text-[11px] leading-relaxed">
                  {file.patch.split("\n").map((line, i) => {
                    let cls = "text-slate-400";
                    if (line.startsWith("+") && !line.startsWith("+++")) cls = "bg-emerald-500/15 text-emerald-300";
                    else if (line.startsWith("-") && !line.startsWith("---")) cls = "bg-rose-500/15 text-rose-300";
                    else if (line.startsWith("@@")) cls = "text-indigo-400";
                    return (
                      <div key={i} className={`px-1 ${cls}`}>
                        {line || " "}
                      </div>
                    );
                  })}
                </pre>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
