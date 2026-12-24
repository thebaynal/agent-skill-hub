import { useEffect, useState } from "react";
import { CheckCircle2, RefreshCw } from "lucide-react";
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
      onNotify(`Synced "${skillName}" from ${AGENT_META[fromAgent].label} to ${AGENT_META[toAgent].label}.`);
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
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Source agent"
            value={fromAgent}
            onChange={(e) => setFromAgent(e.target.value as AgentId)}
            className="h-8 rounded-md border border-rule-2 bg-key-face px-2.5 text-xs font-medium text-ink"
          >
            {ALL_AGENTS.map((a) => (
              <option key={a} value={a}>
                {AGENT_META[a].label}
              </option>
            ))}
          </select>
          <span className="text-xs text-muted">vs</span>
          <select
            aria-label="Target agent"
            value={toAgent}
            onChange={(e) => setToAgent(e.target.value as AgentId)}
            className="h-8 rounded-md border border-rule-2 bg-key-face px-2.5 text-xs font-medium text-ink"
          >
            {ALL_AGENTS.map((a) => (
              <option key={a} value={a}>
                {AGENT_META[a].label}
              </option>
            ))}
          </select>
          <select
            aria-label="Diff scope"
            value={scope}
            onChange={(e) => setScope(e.target.value as SkillScope)}
            className="h-8 rounded-md border border-rule-2 bg-key-face px-2.5 text-xs font-medium text-ink"
          >
            <option value="global">Global</option>
            <option value="workspace">Workspace</option>
          </select>
        </div>

        <button
          type="button"
          disabled={syncing || !diff || diff.identical}
          onClick={pushLeftToRight}
          className="btn-primary inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium whitespace-nowrap"
        >
          {syncing ? <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
          Push {AGENT_META[fromAgent].short} to {AGENT_META[toAgent].short}
        </button>
      </div>

      {loading && <div className="text-xs text-muted">Computing diff…</div>}
      {error && (
        <div className="rounded-md border border-warn/35 bg-warn-soft p-3 text-xs font-medium text-warn-ink">
          {error}
        </div>
      )}

      {diff && diff.identical && (
        <div className="flex items-center gap-2 rounded-md border border-ok/30 bg-ok-soft p-3.5 text-xs font-medium text-ok-ink">
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          All {diff.files.length} file(s) are identical between {AGENT_META[fromAgent].label} and{" "}
          {AGENT_META[toAgent].label}.
        </div>
      )}

      {diff && !diff.identical && (
        <div className="space-y-3">
          {diff.files.map((file) => (
            <div key={file.file} className="overflow-hidden rounded-md border border-graphite-2 bg-graphite">
              <div className="flex items-center justify-between border-b border-graphite-2 bg-graphite-2 px-3.5 py-2 text-xs">
                <span className="font-mono text-graphite-ink">{file.file}</span>
                <span
                  className={`rounded-sm px-2 py-0.5 text-[11px] font-medium capitalize ${
                    file.status === "modified"
                      ? "bg-warn-soft text-warn-ink"
                      : file.status === "added"
                        ? "bg-ok-soft text-ok-ink"
                        : file.status === "removed"
                          ? "bg-danger-soft text-danger-ink"
                          : "bg-paper-2 text-ink-2"
                  }`}
                >
                  {file.status}
                </span>
              </div>
              {file.patch && (
                <pre className="overflow-x-auto p-3.5 text-xs leading-relaxed">
                  {file.patch.split("\n").map((line, i) => {
                    let cls = "text-graphite-muted";
                    if (line.startsWith("+") && !line.startsWith("+++")) cls = "bg-code-add-bg text-code-add-ink";
                    else if (line.startsWith("-") && !line.startsWith("---")) cls = "bg-code-del-bg text-code-del-ink";
                    else if (line.startsWith("@@")) cls = "text-accent-2";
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
