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
      onNotify(`Added and indexed "${repo}" (${res.summary.totalCount} total skills).`);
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
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), "error");
    }
  }

  async function handleRemove(ref: string) {
    try {
      const next = await api.removeSource(ref);
      setConfig(next);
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
        `Configured MCP for ${AGENT_META[agent].label} (${first.action} at ${first.targetPath}${first.backupPath ? ", backup saved" : ""}).`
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
            <h2 className="flex items-center gap-2 text-base font-bold text-ink">
              <Terminal className="h-4 w-4 text-accent" aria-hidden="true" />
              Unified local MCP server setup
            </h2>
            <p className="text-xs text-ink-2">
              Connect Claude Code, OpenAI Codex, and Google Antigravity to one local stdio MCP server. Automatic{" "}
              <code className="font-mono text-ink">.bak</code> backups are created before writing.
            </p>
          </div>
          <label className="ceramic-pill flex cursor-pointer items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium text-ink">
            <input
              type="checkbox"
              checked={antigravityPlugin}
              onChange={(e) => setAntigravityPlugin(e.target.checked)}
              className="rounded border-field accent-accent"
            />
            Install Antigravity as native plugin (includes meta-skill)
          </label>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          {setupInfo.map((info) => (
            <div key={info.agent} className="ceramic-card flex flex-col justify-between rounded-[20px] p-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 font-bold text-ink">
                    <AgentLogo agent={info.agent} className="h-5 w-5" />
                    {info.label}
                  </span>
                  {info.mcpConfigured ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-ok-soft px-2.5 py-0.5 text-[11px] font-semibold text-ok-ink">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      Connected
                    </span>
                  ) : (
                    <span className="rounded-full bg-surface-well px-2.5 py-0.5 text-[11px] font-medium text-muted">
                      Not configured
                    </span>
                  )}
                </div>

                <div className="space-y-1 text-[11px] text-ink-2">
                  <div>
                    Skills: <span className="font-semibold text-ink tabular-nums">{info.installedGlobalCount}</span>{" "}
                    global,{" "}
                    <span className="font-semibold text-ink tabular-nums">{info.installedWorkspaceCount}</span> workspace
                  </div>
                  <div className="truncate font-mono text-muted" title={info.mcpConfigPath}>
                    Config: {info.mcpConfigPath}
                  </div>
                </div>

                <pre className="max-h-36 overflow-auto rounded-xl bg-code-bg p-3 font-mono text-[11px] leading-relaxed text-code-ink">
                  {info.configSnippet}
                </pre>
              </div>

              <div className="mt-3.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopySnippet(info.agent, info.configSnippet)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-rule bg-surface-raised px-2.5 py-2 text-xs font-semibold whitespace-nowrap text-ink transition-colors hover:bg-surface-well"
                >
                  {copiedAgent === info.agent ? (
                    <Check className="h-3.5 w-3.5 text-ok-ink" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {copiedAgent === info.agent ? "Copied" : "Copy snippet"}
                </button>
                <button
                  type="button"
                  disabled={applyingAgent === info.agent}
                  onClick={() => void handleApplyMcp(info.agent)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-ink px-2.5 py-2 text-xs font-semibold whitespace-nowrap text-on-accent transition-colors hover:bg-ink-2"
                >
                  <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
                  {applyingAgent === info.agent ? "Applying…" : "Apply setup"}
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
            <h2 className="text-base font-bold text-ink">Remote and team skill sources</h2>
            <p className="text-xs text-ink-2">
              Private Git repos sync using your system <code className="font-mono text-ink">git</code> SSH or HTTPS
              credentials.
            </p>
          </div>
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void handleRefreshRemote()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold whitespace-nowrap text-on-accent transition-colors hover:bg-accent-strong"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} aria-hidden="true" />
            {refreshing ? "Syncing remote catalogs…" : "Refresh all remote sources"}
          </button>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          {/* Private/Team Git */}
          <div className="ceramic-card rounded-[20px] p-4">
            <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-ink">
              <FolderGit2 className="h-4 w-4 text-accent" aria-hidden="true" />
              Private and team Git repos
            </h3>
            <form onSubmit={handleAddGit} className="mb-3 space-y-2">
              <input
                aria-label="Git repository URL"
                value={gitUrl}
                onChange={(e) => setGitUrl(e.target.value)}
                placeholder="git@github.com:org/team-skills.git"
                className="w-full rounded-xl border border-field bg-surface-raised px-3 py-2 text-xs text-ink placeholder:text-muted"
              />
              <div className="flex gap-2">
                <input
                  aria-label="Git repo label"
                  value={gitName}
                  onChange={(e) => setGitName(e.target.value)}
                  placeholder="Label (optional)"
                  className="flex-1 rounded-xl border border-field bg-surface-raised px-3 py-1.5 text-xs text-ink placeholder:text-muted"
                />
                <input
                  aria-label="Git branch"
                  value={gitBranch}
                  onChange={(e) => setGitBranch(e.target.value)}
                  placeholder="Branch"
                  className="w-24 rounded-xl border border-field bg-surface-raised px-2.5 py-1.5 text-xs text-ink placeholder:text-muted"
                />
              </div>
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1 rounded-xl bg-accent-soft py-2 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent/20"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Git repo
              </button>
            </form>
            <ul className="divide-y divide-rule/70">
              {(config?.gitRepos ?? []).map((repo) => (
                <li key={repo.url} className="flex items-center justify-between gap-2 py-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-ink">{repo.name}</div>
                    <div className="truncate font-mono text-[11px] text-muted">{repo.url}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRemove(repo.url)}
                    className="rounded-lg p-1 text-muted transition-colors hover:text-danger-ink"
                    title="Remove"
                    aria-label={`Remove ${repo.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
            {config && config.gitRepos.length === 0 && (
              <p className="text-xs text-muted">No private or team Git repositories added yet.</p>
            )}
          </div>

          {/* Public GitHub */}
          <div className="ceramic-card rounded-[20px] p-4">
            <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-ink">
              <Globe className="h-4 w-4 text-amber-ink" aria-hidden="true" />
              Public GitHub repos
            </h3>
            <form onSubmit={handleAddGithub} className="mb-3 flex gap-2">
              <input
                aria-label="GitHub repository owner/repo"
                value={githubInput}
                onChange={(e) => setGithubInput(e.target.value)}
                placeholder="owner/repo"
                className="flex-1 rounded-xl border border-field bg-surface-raised px-3 py-2 text-xs text-ink placeholder:text-muted"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-xl bg-amber-soft px-3 py-2 text-xs font-semibold whitespace-nowrap text-amber-ink transition-colors hover:bg-amber/25"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add
              </button>
            </form>
            <ul className="divide-y divide-rule/70">
              {(config?.githubRepos ?? []).map((repo) => (
                <li key={repo} className="flex items-center justify-between py-2 font-mono text-xs text-ink">
                  <span className="truncate">{repo}</span>
                  <button
                    type="button"
                    onClick={() => void handleRemove(repo)}
                    className="rounded-lg p-1 text-muted transition-colors hover:text-danger-ink"
                    title="Remove"
                    aria-label={`Remove ${repo}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* JSON Registries */}
          <div className="ceramic-card rounded-[20px] p-4">
            <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-ink">
              <Globe className="h-4 w-4 text-teal-ink" aria-hidden="true" />
              JSON registries
            </h3>
            <form onSubmit={handleAddRegistry} className="mb-3 space-y-2">
              <input
                aria-label="Registry JSON URL"
                value={regUrl}
                onChange={(e) => setRegUrl(e.target.value)}
                placeholder="https://example.com/skills-registry.json"
                className="w-full rounded-xl border border-field bg-surface-raised px-3 py-2 text-xs text-ink placeholder:text-muted"
              />
              <div className="flex gap-2">
                <input
                  aria-label="Registry display name"
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="Registry name (optional)"
                  className="flex-1 rounded-xl border border-field bg-surface-raised px-3 py-1.5 text-xs text-ink placeholder:text-muted"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-xl bg-teal-soft px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-teal-ink transition-colors hover:bg-teal-ink/15"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add
                </button>
              </div>
            </form>
            <ul className="divide-y divide-rule/70">
              {(config?.registries ?? []).map((reg) => (
                <li key={reg.url} className="flex items-center justify-between gap-2 py-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-ink">{reg.name}</div>
                    <div className="truncate font-mono text-[11px] text-muted">{reg.url}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRemove(reg.url)}
                    className="rounded-lg p-1 text-muted transition-colors hover:text-danger-ink"
                    title="Remove"
                    aria-label={`Remove ${reg.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
            {config && config.registries.length === 0 && (
              <p className="text-xs text-muted">No custom JSON registries configured.</p>
            )}
          </div>
        </div>
      </section>

      {/* Recommended Dev & Anti-AI Slop Packs */}
      {recommendedPacks.length > 0 && (
        <section className="space-y-3">
          <div>
            <h2 className="text-base font-bold text-ink">Recommended developer and anti-AI-slop packs</h2>
            <p className="text-xs text-ink-2">
              Add and index curated public skill repositories, including 300+ skill collections.
            </p>
          </div>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {recommendedPacks.map((pack) => (
              <div key={pack.repo} className="ceramic-card flex flex-col justify-between rounded-2xl p-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-xs font-bold text-ink">{pack.label}</div>
                    <span className="shrink-0 rounded-full bg-surface-well px-2 py-0.5 text-[11px] font-semibold text-ink-2">
                      {pack.category}
                    </span>
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-accent-ink">{pack.repo}</div>
                  <p className="mt-1.5 text-xs text-ink-2">{pack.description}</p>
                </div>

                <div className="mt-3">
                  <button
                    type="button"
                    disabled={pack.tracked || trackingPack === pack.repo}
                    onClick={() => void handleTrackPack(pack.repo)}
                    className={`inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                      pack.tracked
                        ? "border border-ok/30 bg-ok-soft text-ok-ink"
                        : "bg-ink text-on-accent hover:bg-ink-2"
                    }`}
                  >
                    {pack.tracked ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Tracked
                      </>
                    ) : trackingPack === pack.repo ? (
                      "Adding and indexing…"
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        Add and index pack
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
