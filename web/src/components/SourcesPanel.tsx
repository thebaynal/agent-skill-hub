import { useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  FolderGit2,
  Globe,
  Plus,
  RefreshCw,
  Terminal,
  Trash2,
  Wrench
} from "lucide-react";
import { api } from "../api";
import { AGENT_META, type AgentId, type AgentSetupInfo, type AppConfig } from "../types";

interface SourcesPanelProps {
  onRefreshed: () => Promise<void>;
  onNotify: (msg: string, tone?: "ok" | "error") => void;
}

export function SourcesPanel({ onRefreshed, onNotify }: SourcesPanelProps) {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [setupInfo, setSetupInfo] = useState<AgentSetupInfo[]>([]);
  const [githubInput, setGithubInput] = useState("");
  const [gitUrl, setGitUrl] = useState("");
  const [gitName, setGitName] = useState("");
  const [gitBranch, setGitBranch] = useState("");
  const [regUrl, setRegUrl] = useState("");
  const [regName, setRegName] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [copiedAgent, setCopiedAgent] = useState<string | null>(null);
  const [applyingAgent, setApplyingAgent] = useState<string | null>(null);
  const [antigravityPlugin, setAntigravityPlugin] = useState(true);

  async function loadAll() {
    try {
      const [cfg, setup] = await Promise.all([api.getSources(), api.getSetupStatus()]);
      setConfig(cfg);
      setSetupInfo(setup.agents);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), "error");
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  async function handleAddGithub(e: React.FormEvent) {
    e.preventDefault();
    if (!githubInput.trim()) return;
    try {
      const next = await api.addGithubRepo(githubInput.trim());
      setConfig(next);
      setGithubInput("");
      onNotify(`Added GitHub repo "${githubInput.trim()}". Click Refresh to index its skills.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), "error");
    }
  }

  async function handleAddGit(e: React.FormEvent) {
    e.preventDefault();
    if (!gitUrl.trim()) return;
    try {
      const next = await api.addGitRepo({
        url: gitUrl.trim(),
        name: gitName.trim() || undefined,
        branch: gitBranch.trim() || undefined
      });
      setConfig(next);
      setGitUrl("");
      setGitName("");
      setGitBranch("");
      onNotify("Added private/team Git repo. Click Refresh Remote Sources to clone & index.");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), "error");
    }
  }

  async function handleAddRegistry(e: React.FormEvent) {
    e.preventDefault();
    if (!regUrl.trim()) return;
    try {
      const next = await api.addRegistry({ url: regUrl.trim(), name: regName.trim() || undefined });
      setConfig(next);
      setRegUrl("");
      setRegName("");
      onNotify("Added JSON registry source.");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), "error");
    }
  }

  async function handleRemove(ref: string) {
    try {
      const next = await api.removeSource(ref);
      setConfig(next);
      onNotify(`Removed source "${ref}".`);
      await onRefreshed();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), "error");
    }
  }

  async function handleRefreshRemote() {
    setRefreshing(true);
    try {
      const res = await api.refreshIndex(true, true);
      if (res.errors.length > 0) {
        onNotify(
          `Indexed ${res.totalCount} skills (${res.errors.length} warning(s): ${res.errors[0].source}: ${res.errors[0].error})`,
          "error"
        );
      } else {
        onNotify(`Refreshed ${res.totalCount} skills (${res.localCount} local, ${res.remoteCount} remote).`);
      }
      await onRefreshed();
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setRefreshing(false);
    }
  }

  async function handleCopySnippet(agent: AgentId, snippet: string) {
    await navigator.clipboard.writeText(snippet);
    setCopiedAgent(agent);
    setTimeout(() => setCopiedAgent(null), 1500);
  }

  async function handleApplyMcp(agent: AgentId) {
    setApplyingAgent(agent);
    try {
      const res = await api.applySetup({
        agents: [agent],
        dryRun: false,
        antigravityPlugin: agent === "antigravity" ? antigravityPlugin : false
      });
      const first = res.actions[0];
      onNotify(
        `Configured MCP for ${AGENT_META[agent].label} (${first.action} -> ${first.targetPath}${first.backupPath ? ", backup saved" : ""}).`
      );
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setApplyingAgent(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* MCP Setup Section */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-100">
              <Terminal className="h-4 w-4 text-indigo-400" />
              Unified Local MCP Server Setup
            </h2>
            <p className="text-xs text-slate-400">
              Connect Claude Code, OpenAI Codex, and Google Antigravity to one local stdio MCP server. Automatic{" "}
              <code className="text-slate-300">.bak</code> backups are created before writing.
            </p>
          </div>
          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-800 bg-[#11151e] px-3 py-1.5 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={antigravityPlugin}
              onChange={(e) => setAntigravityPlugin(e.target.checked)}
              className="rounded border-slate-600 bg-slate-900"
            />
            Install Antigravity as native plugin (includes meta-skill)
          </label>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          {setupInfo.map((info) => (
            <div key={info.agent} className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#11151e] p-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className={`font-semibold ${AGENT_META[info.agent].colorClass}`}>{info.label}</span>
                  {info.mcpConfigured ? (
                    <span className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" />
                      Connected
                    </span>
                  ) : (
                    <span className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-[11px] text-slate-400">
                      Not Configured
                    </span>
                  )}
                </div>

                <div className="space-y-1 font-mono text-[11px] text-slate-400">
                  <div>
                    Skills: <span className="text-slate-200">{info.installedGlobalCount}</span> global •{" "}
                    <span className="text-slate-200">{info.installedWorkspaceCount}</span> workspace
                  </div>
                  <div className="truncate" title={info.mcpConfigPath}>
                    Config: {info.mcpConfigPath}
                  </div>
                </div>

                <pre className="max-h-36 overflow-auto rounded-lg border border-slate-800 bg-[#090b10] p-2.5 font-mono text-[10px] leading-relaxed text-slate-300">
                  {info.configSnippet}
                </pre>
              </div>

              <div className="mt-3 flex items-center gap-2">
                <button
                  onClick={() => void handleCopySnippet(info.agent, info.configSnippet)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
                >
                  {copiedAgent === info.agent ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedAgent === info.agent ? "Copied" : "Copy Snippet"}
                </button>
                <button
                  disabled={applyingAgent === info.agent}
                  onClick={() => void handleApplyMcp(info.agent)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  <Wrench className="h-3.5 w-3.5" />
                  {applyingAgent === info.agent ? "Applying..." : "Apply Setup"}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Remote Sources Section */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-100">Remote & Team Skill Sources</h2>
            <p className="text-xs text-slate-400">
              Private Git repos sync using your system <code className="text-slate-300">git</code> SSH/HTTPS credentials.
            </p>
          </div>
          <button
            disabled={refreshing}
            onClick={() => void handleRefreshRemote()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            {refreshing ? "Syncing Remote Catalogs..." : "Refresh All Remote Sources"}
          </button>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          {/* Private/Team Git */}
          <div className="rounded-xl border border-slate-800 bg-[#11151e] p-4">
            <h3 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-violet-300">
              <FolderGit2 className="h-4 w-4" />
              Private / Team Git Repos
            </h3>
            <form onSubmit={handleAddGit} className="mb-3 space-y-2">
              <input
                value={gitUrl}
                onChange={(e) => setGitUrl(e.target.value)}
                placeholder="git@github.com:org/team-skills.git"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
              />
              <div className="flex gap-2">
                <input
                  value={gitName}
                  onChange={(e) => setGitName(e.target.value)}
                  placeholder="Label (optional)"
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500"
                />
                <input
                  value={gitBranch}
                  onChange={(e) => setGitBranch(e.target.value)}
                  placeholder="Branch"
                  className="w-24 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 placeholder:text-slate-500"
                />
              </div>
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1 rounded-lg border border-violet-500/40 bg-violet-600/20 py-1.5 text-xs font-medium text-violet-200 hover:bg-violet-600/30"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Git Repo
              </button>
            </form>
            <div className="space-y-1.5">
              {(config?.gitRepos ?? []).map((repo) => (
                <div
                  key={repo.url}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/60 px-2.5 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-200">{repo.name}</div>
                    <div className="truncate font-mono text-[10px] text-slate-500">{repo.url}</div>
                  </div>
                  <button
                    onClick={() => void handleRemove(repo.url)}
                    className="p-1 text-slate-500 hover:text-rose-400"
                    title="Remove"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              {config && config.gitRepos.length === 0 && (
                <p className="text-xs text-slate-500">No private/team Git repositories added yet.</p>
              )}
            </div>
          </div>

          {/* Public GitHub */}
          <div className="rounded-xl border border-slate-800 bg-[#11151e] p-4">
            <h3 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-sky-300">
              <Globe className="h-4 w-4" />
              Public GitHub Repos
            </h3>
            <form onSubmit={handleAddGithub} className="mb-3 flex gap-2">
              <input
                value={githubInput}
                onChange={(e) => setGithubInput(e.target.value)}
                placeholder="owner/repo"
                className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-600/20 px-3 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-600/30"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </form>
            <div className="space-y-1.5">
              {(config?.githubRepos ?? []).map((repo) => (
                <div
                  key={repo}
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/60 px-2.5 py-2 font-mono text-xs text-slate-200"
                >
                  <span>{repo}</span>
                  <button
                    onClick={() => void handleRemove(repo)}
                    className="p-1 text-slate-500 hover:text-rose-400"
                    title="Remove"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* JSON Registries */}
          <div className="rounded-xl border border-slate-800 bg-[#11151e] p-4">
            <h3 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-teal-300">
              <Globe className="h-4 w-4" />
              JSON Registries
            </h3>
            <form onSubmit={handleAddRegistry} className="mb-3 space-y-2">
              <input
                value={regUrl}
                onChange={(e) => setRegUrl(e.target.value)}
                placeholder="https://example.com/skills-registry.json"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500"
              />
              <div className="flex gap-2">
                <input
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="Registry name (optional)"
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-lg border border-teal-500/40 bg-teal-600/20 px-3 py-1.5 text-xs font-medium text-teal-200 hover:bg-teal-600/30"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </button>
              </div>
            </form>
            <div className="space-y-1.5">
              {(config?.registries ?? []).map((reg) => (
                <div
                  key={reg.url}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/60 px-2.5 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-200">{reg.name}</div>
                    <div className="truncate font-mono text-[10px] text-slate-500">{reg.url}</div>
                  </div>
                  <button
                    onClick={() => void handleRemove(reg.url)}
                    className="p-1 text-slate-500 hover:text-rose-400"
                    title="Remove"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              {config && config.registries.length === 0 && (
                <p className="text-xs text-slate-500">No custom JSON registries configured.</p>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
