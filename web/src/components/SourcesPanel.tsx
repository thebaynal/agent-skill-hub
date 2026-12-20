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
import { AGENT_META, type AgentId, type AgentSetupInfo, type AppConfig, type RecommendedRepoPack } from "../types";
import { AgentLogo } from "./AiLogos";

interface SourcesPanelProps {
  onRefreshed: () => Promise<void>;
  onNotify: (msg: string, tone?: "ok" | "error") => void;
}

export function SourcesPanel({ onRefreshed, onNotify }: SourcesPanelProps) {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [setupInfo, setSetupInfo] = useState<AgentSetupInfo[]>([]);
  const [recommendedPacks, setRecommendedPacks] = useState<RecommendedRepoPack[]>([]);
  const [trackingPack, setTrackingPack] = useState<string | null>(null);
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
      const [cfg, setup, rec] = await Promise.all([
        api.getSources(),
        api.getSetupStatus(),
        api.getRecommendedPacks()
      ]);
      setConfig(cfg);
      setSetupInfo(setup.agents);
      setRecommendedPacks(rec.packs);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), "error");
    }
  }

  async function handleTrackPack(repo: string) {
    setTrackingPack(repo);
    try {
      const res = await api.trackAndIndexGitHubRepo(repo);
      onNotify(`Added & indexed "${repo}" (${res.summary.totalCount} total skills).`);
      await loadAll();
      await onRefreshed();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setTrackingPack(null);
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
      onNotify("Added private/team Git repo. Click Refresh All Remote Sources to clone & index.");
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
            <h2 className="flex items-center gap-2 text-base font-bold text-[#14161a]">
              <Terminal className="h-4 w-4 text-[#6e7bf2]" />
              Unified Local MCP Server Setup
            </h2>
            <p className="text-xs text-[#5c6473]">
              Connect Claude Code, OpenAI Codex, and Google Antigravity to one local stdio MCP server. Automatic{" "}
              <code className="font-mono text-[#14161a]">.bak</code> backups are created before writing.
            </p>
          </div>
          <label className="ceramic-pill flex cursor-pointer items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium text-[#14161a]">
            <input
              type="checkbox"
              checked={antigravityPlugin}
              onChange={(e) => setAntigravityPlugin(e.target.checked)}
              className="rounded border-black/20"
            />
            Install Antigravity as native plugin (includes meta-skill)
          </label>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          {setupInfo.map((info) => (
            <div key={info.agent} className="ceramic-card flex flex-col justify-between rounded-[20px] p-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 font-bold text-[#14161a]">
                    <AgentLogo agent={info.agent} className="h-5 w-5" />
                    {info.label}
                  </span>
                  {info.mcpConfigured ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-600/25 bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                      <CheckCircle2 className="h-3 w-3" />
                      Connected
                    </span>
                  ) : (
                    <span className="rounded-full border border-black/10 bg-black/[0.04] px-2.5 py-0.5 text-[11px] font-medium text-[#6b7280]">
                      Not Configured
                    </span>
                  )}
                </div>

                <div className="space-y-1 font-mono text-[11px] text-[#5c6473]">
                  <div>
                    Skills: <span className="font-semibold text-[#14161a]">{info.installedGlobalCount}</span> global •{" "}
                    <span className="font-semibold text-[#14161a]">{info.installedWorkspaceCount}</span> workspace
                  </div>
                  <div className="truncate" title={info.mcpConfigPath}>
                    Config: {info.mcpConfigPath}
                  </div>
                </div>

                <pre className="max-h-36 overflow-auto rounded-xl bg-[#171a22] p-3 font-mono text-[10px] leading-relaxed text-slate-200">
                  {info.configSnippet}
                </pre>
              </div>

              <div className="mt-3.5 flex items-center gap-2">
                <button
                  onClick={() => void handleCopySnippet(info.agent, info.configSnippet)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-black/10 bg-white px-2.5 py-2 text-xs font-semibold text-[#14161a] hover:bg-[#f4f5f8]"
                >
                  {copiedAgent === info.agent ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedAgent === info.agent ? "Copied" : "Copy Snippet"}
                </button>
                <button
                  disabled={applyingAgent === info.agent}
                  onClick={() => void handleApplyMcp(info.agent)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#14161a] px-2.5 py-2 text-xs font-semibold text-white hover:bg-[#2a2f3a] disabled:opacity-50"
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
            <h2 className="text-base font-bold text-[#14161a]">Remote & Team Skill Sources</h2>
            <p className="text-xs text-[#5c6473]">
              Private Git repos sync using your system <code className="font-mono text-[#14161a]">git</code> SSH/HTTPS credentials.
            </p>
          </div>
          <button
            disabled={refreshing}
            onClick={() => void handleRefreshRemote()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#6e7bf2] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5865e8] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            {refreshing ? "Syncing Remote Catalogs..." : "Refresh All Remote Sources"}
          </button>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          {/* Private/Team Git */}
          <div className="ceramic-card rounded-[20px] p-4">
            <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-[#14161a]">
              <FolderGit2 className="h-4 w-4 text-[#6e7bf2]" />
              Private / Team Git Repos
            </h3>
            <form onSubmit={handleAddGit} className="mb-3 space-y-2">
              <input
                value={gitUrl}
                onChange={(e) => setGitUrl(e.target.value)}
                placeholder="git@github.com:org/team-skills.git"
                className="w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-xs text-[#14161a] placeholder:text-[#9ca3af] focus:border-[#6e7bf2] focus:outline-none"
              />
              <div className="flex gap-2">
                <input
                  value={gitName}
                  onChange={(e) => setGitName(e.target.value)}
                  placeholder="Label (optional)"
                  className="flex-1 rounded-xl border border-black/10 bg-white px-3 py-1.5 text-xs text-[#14161a] placeholder:text-[#9ca3af]"
                />
                <input
                  value={gitBranch}
                  onChange={(e) => setGitBranch(e.target.value)}
                  placeholder="Branch"
                  className="w-24 rounded-xl border border-black/10 bg-white px-2.5 py-1.5 text-xs text-[#14161a] placeholder:text-[#9ca3af]"
                />
              </div>
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1 rounded-xl bg-[#6e7bf2]/15 py-2 text-xs font-semibold text-[#4956d4] hover:bg-[#6e7bf2]/25"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Git Repo
              </button>
            </form>
            <div className="space-y-1.5">
              {(config?.gitRepos ?? []).map((repo) => (
                <div
                  key={repo.url}
                  className="flex items-center justify-between gap-2 rounded-xl border border-black/[0.06] bg-white px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[#14161a]">{repo.name}</div>
                    <div className="truncate font-mono text-[10px] text-[#6b7280]">{repo.url}</div>
                  </div>
                  <button onClick={() => void handleRemove(repo.url)} className="p-1 text-[#9ca3af] hover:text-rose-600" title="Remove">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              {config && config.gitRepos.length === 0 && (
                <p className="text-xs text-[#7c828f]">No private/team Git repositories added yet.</p>
              )}
            </div>
          </div>

          {/* Public GitHub */}
          <div className="ceramic-card rounded-[20px] p-4">
            <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-[#14161a]">
              <Globe className="h-4 w-4 text-[#f59e0b]" />
              Public GitHub Repos
            </h3>
            <form onSubmit={handleAddGithub} className="mb-3 flex gap-2">
              <input
                value={githubInput}
                onChange={(e) => setGithubInput(e.target.value)}
                placeholder="owner/repo"
                className="flex-1 rounded-xl border border-black/10 bg-white px-3 py-2 text-xs text-[#14161a] placeholder:text-[#9ca3af] focus:border-[#6e7bf2] focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-xl bg-[#f59e0b]/18 px-3 py-2 text-xs font-semibold text-[#b45309] hover:bg-[#f59e0b]/28"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </form>
            <div className="space-y-1.5">
              {(config?.githubRepos ?? []).map((repo) => (
                <div
                  key={repo}
                  className="flex items-center justify-between rounded-xl border border-black/[0.06] bg-white px-3 py-2 font-mono text-xs text-[#14161a]"
                >
                  <span>{repo}</span>
                  <button onClick={() => void handleRemove(repo)} className="p-1 text-[#9ca3af] hover:text-rose-600" title="Remove">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* JSON Registries */}
          <div className="ceramic-card rounded-[20px] p-4">
            <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-[#14161a]">
              <Globe className="h-4 w-4 text-teal-600" />
              JSON Registries
            </h3>
            <form onSubmit={handleAddRegistry} className="mb-3 space-y-2">
              <input
                value={regUrl}
                onChange={(e) => setRegUrl(e.target.value)}
                placeholder="https://example.com/skills-registry.json"
                className="w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-xs text-[#14161a] placeholder:text-[#9ca3af]"
              />
              <div className="flex gap-2">
                <input
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="Registry name (optional)"
                  className="flex-1 rounded-xl border border-black/10 bg-white px-3 py-1.5 text-xs text-[#14161a] placeholder:text-[#9ca3af]"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-xl bg-teal-500/15 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-500/25"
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
                  className="flex items-center justify-between gap-2 rounded-xl border border-black/[0.06] bg-white px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[#14161a]">{reg.name}</div>
                    <div className="truncate font-mono text-[10px] text-[#6b7280]">{reg.url}</div>
                  </div>
                  <button onClick={() => void handleRemove(reg.url)} className="p-1 text-[#9ca3af] hover:text-rose-600" title="Remove">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              {config && config.registries.length === 0 && (
                <p className="text-xs text-[#7c828f]">No custom JSON registries configured.</p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Recommended Dev & Anti-AI Slop Packs */}
      {recommendedPacks.length > 0 && (
        <section className="space-y-3">
          <div>
            <h2 className="text-base font-bold text-[#14161a]">Recommended Developer & Anti-AI Slop Packs</h2>
            <p className="text-xs text-[#5c6473]">
              One-click add & index curated public skill repositories (including 300+ skill mega-packs).
            </p>
          </div>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {recommendedPacks.map((pack) => (
              <div key={pack.repo} className="ceramic-card flex flex-col justify-between rounded-2xl p-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-xs font-bold text-[#14161a]">{pack.label}</div>
                    <span className="shrink-0 rounded-full border border-black/8 bg-white px-2 py-0.5 text-[10px] font-semibold text-[#5c6473]">
                      {pack.category}
                    </span>
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-[#4956d4]">{pack.repo}</div>
                  <p className="mt-1.5 text-xs text-[#5c6473]">{pack.description}</p>
                </div>

                <div className="mt-3">
                  <button
                    disabled={pack.tracked || trackingPack === pack.repo}
                    onClick={() => void handleTrackPack(pack.repo)}
                    className={`inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                      pack.tracked
                        ? "border border-emerald-600/25 bg-emerald-500/12 text-emerald-700"
                        : "bg-[#14161a] text-white hover:bg-[#2a2f3a] disabled:opacity-50"
                    }`}
                  >
                    {pack.tracked ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Tracked
                      </>
                    ) : trackingPack === pack.repo ? (
                      "Adding & Indexing..."
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" />
                        Add & Index Pack
                      </>
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
