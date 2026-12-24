import { useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  FolderGit2,
  Globe,
  Plus,
  RefreshCw,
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
    <div className="space-y-8">
      {/* Unenclosed page heading */}
      <div className="flex flex-col justify-between gap-4 border-b border-rule pb-5 lg:flex-row lg:items-end">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold text-ink sm:text-[28px]">Sources &amp; MCP</h1>
          <p className="text-sm text-muted">
            Wire Claude Code, OpenAI Codex, and Antigravity to one local stdio MCP server, and manage private Git,
            GitHub, and JSON registries.
          </p>
        </div>

        <button
          type="button"
          disabled={refreshing}
          onClick={() => void handleRefreshRemote()}
          className="btn-primary inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md px-4 text-xs font-medium whitespace-nowrap"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} aria-hidden="true" />
          {refreshing ? "Syncing remote catalogs…" : "Refresh remote sources"}
        </button>
      </div>

      {/* MCP Setup Section */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-ink">Local stdio MCP server</h2>
            <p className="text-xs text-muted">
              Automatic <code className="font-mono text-ink-2">.bak</code> backups are created before writing agent
              config files.
            </p>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-xs text-ink-2 hover:text-ink">
            <input
              type="checkbox"
              checked={antigravityPlugin}
              onChange={(e) => setAntigravityPlugin(e.target.checked)}
              className="rounded-xs border-field accent-accent"
            />
            Install Antigravity as native plugin (includes meta-skill)
          </label>
        </div>

        <div className="grid divide-y divide-rule overflow-hidden rounded-md border border-rule bg-paper lg:grid-cols-3 lg:divide-x lg:divide-y-0">
          {setupInfo.map((info) => (
            <div key={info.agent} className="flex flex-col justify-between p-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 font-[var(--font-display)] text-sm font-semibold text-ink">
                    <AgentLogo agent={info.agent} className="h-4 w-4" />
                    {info.label}
                  </span>
                  {info.mcpConfigured ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-ok-ink">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Connected
                    </span>
                  ) : (
                    <span className="text-xs text-muted">Not configured</span>
                  )}
                </div>

                <div className="space-y-1 text-xs text-ink-2">
                  <div>
                    Skills:{" "}
                    <span className="font-mono text-ink tabular-nums">{info.installedGlobalCount}</span> global,{" "}
                    <span className="font-mono text-ink tabular-nums">{info.installedWorkspaceCount}</span> workspace
                  </div>
                  <div className="truncate font-mono text-[11px] text-muted" title={info.mcpConfigPath}>
                    {info.mcpConfigPath}
                  </div>
                </div>

                <pre className="max-h-36 overflow-auto rounded-md border border-graphite-2 bg-graphite p-3 font-mono text-[11px] leading-relaxed text-graphite-ink">
                  {info.configSnippet}
                </pre>
              </div>

              <div className="mt-3.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopySnippet(info.agent, info.configSnippet)}
                  className="btn-secondary inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md px-2.5 text-xs font-medium whitespace-nowrap"
                >
                  {copiedAgent === info.agent ? (
                    <Check className="h-3.5 w-3.5 text-ok-ink" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {copiedAgent === info.agent ? "Copied" : "Copy"}
                </button>
                <button
                  type="button"
                  disabled={applyingAgent === info.agent}
                  onClick={() => void handleApplyMcp(info.agent)}
                  className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md border border-graphite bg-graphite px-2.5 text-xs font-medium whitespace-nowrap text-graphite-ink transition-colors hover:bg-graphite-2"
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
      <section className="space-y-3">
        <div>
          <h2 className="text-base font-semibold text-ink">Remote and team skill sources</h2>
          <p className="text-xs text-muted">
            Private Git repos sync using your system <code className="font-mono text-ink-2">git</code> SSH or HTTPS
            credentials.
          </p>
        </div>

        <div className="grid divide-y divide-rule overflow-hidden rounded-md border border-rule bg-paper lg:grid-cols-3 lg:divide-x lg:divide-y-0">
          {/* Private/Team Git */}
          <div className="p-4">
            <h3 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-ink">
              <FolderGit2 className="h-4 w-4 text-accent" aria-hidden="true" />
              Private and team Git
            </h3>
            <form onSubmit={handleAddGit} className="mb-3 space-y-2">
              <input
                aria-label="Git repository URL"
                value={gitUrl}
                onChange={(e) => setGitUrl(e.target.value)}
                placeholder="git@github.com:org/team-skills.git"
                className="h-9 w-full rounded-md border border-rule-2 bg-key-face px-3 text-xs text-ink placeholder:text-muted"
              />
              <div className="flex gap-2">
                <input
                  aria-label="Git repo label"
                  value={gitName}
                  onChange={(e) => setGitName(e.target.value)}
                  placeholder="Label (optional)"
                  className="h-8 flex-1 rounded-md border border-rule-2 bg-key-face px-2.5 text-xs text-ink placeholder:text-muted"
                />
                <input
                  aria-label="Git branch"
                  value={gitBranch}
                  onChange={(e) => setGitBranch(e.target.value)}
                  placeholder="Branch"
                  className="h-8 w-24 rounded-md border border-rule-2 bg-key-face px-2.5 text-xs text-ink placeholder:text-muted"
                />
              </div>
              <button
                type="submit"
                className="btn-secondary inline-flex h-8 w-full items-center justify-center gap-1 rounded-md text-xs font-medium"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Git repo
              </button>
            </form>
            <ul className="divide-y divide-rule">
              {(config?.gitRepos ?? []).map((repo) => (
                <li key={repo.url} className="flex items-center justify-between gap-2 py-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-ink">{repo.name}</div>
                    <div className="truncate font-mono text-[11px] text-muted">{repo.url}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRemove(repo.url)}
                    className="rounded-sm p-1 text-muted transition-colors hover:text-danger-ink"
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
          <div className="p-4">
            <h3 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-ink">
              <Globe className="h-4 w-4 text-accent" aria-hidden="true" />
              Public GitHub repos
            </h3>
            <form onSubmit={handleAddGithub} className="mb-3 flex gap-2">
              <input
                aria-label="GitHub repository owner/repo"
                value={githubInput}
                onChange={(e) => setGithubInput(e.target.value)}
                placeholder="owner/repo"
                className="h-9 flex-1 rounded-md border border-rule-2 bg-key-face px-3 text-xs text-ink placeholder:text-muted"
              />
              <button
                type="submit"
                className="btn-secondary inline-flex h-9 items-center gap-1 rounded-md px-3 text-xs font-medium whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add
              </button>
            </form>
            <ul className="divide-y divide-rule">
              {(config?.githubRepos ?? []).map((repo) => (
                <li key={repo} className="flex items-center justify-between py-2 font-mono text-xs text-ink">
                  <span className="truncate">{repo}</span>
                  <button
                    type="button"
                    onClick={() => void handleRemove(repo)}
                    className="rounded-sm p-1 text-muted transition-colors hover:text-danger-ink"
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
          <div className="p-4">
            <h3 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-ink">
              <Globe className="h-4 w-4 text-accent" aria-hidden="true" />
              JSON registries
            </h3>
            <form onSubmit={handleAddRegistry} className="mb-3 space-y-2">
              <input
                aria-label="Registry JSON URL"
                value={regUrl}
                onChange={(e) => setRegUrl(e.target.value)}
                placeholder="https://example.com/skills-registry.json"
                className="h-9 w-full rounded-md border border-rule-2 bg-key-face px-3 text-xs text-ink placeholder:text-muted"
              />
              <div className="flex gap-2">
                <input
                  aria-label="Registry display name"
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="Registry name (optional)"
                  className="h-8 flex-1 rounded-md border border-rule-2 bg-key-face px-2.5 text-xs text-ink placeholder:text-muted"
                />
                <button
                  type="submit"
                  className="btn-secondary inline-flex h-8 items-center gap-1 rounded-md px-3 text-xs font-medium whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add
                </button>
              </div>
            </form>
            <ul className="divide-y divide-rule">
              {(config?.registries ?? []).map((reg) => (
                <li key={reg.url} className="flex items-center justify-between gap-2 py-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-ink">{reg.name}</div>
                    <div className="truncate font-mono text-[11px] text-muted">{reg.url}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRemove(reg.url)}
                    className="rounded-sm p-1 text-muted transition-colors hover:text-danger-ink"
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

      {/* Recommended Packs (hairline ledger) */}
      {recommendedPacks.length > 0 && (
        <section className="space-y-3">
          <div>
            <h2 className="text-base font-semibold text-ink">Recommended developer and anti-AI-slop packs</h2>
            <p className="text-xs text-muted">
              Track curated public skill repositories directly into your local search catalog.
            </p>
          </div>
          <div className="divide-y divide-rule border-y border-rule">
            {recommendedPacks.map((pack) => (
              <div
                key={pack.repo}
                className="flex flex-col justify-between gap-3 py-3.5 transition-colors hover:bg-paper-2/60 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-[var(--font-display)] text-sm font-medium text-ink">{pack.label}</span>
                    <span className="rounded-sm border border-rule bg-paper-2 px-1.5 py-0.5 text-[11px] font-medium text-ink-2">
                      {pack.category}
                    </span>
                    <span className="font-mono text-[11px] text-accent-deep">{pack.repo}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-ink-2">{pack.description}</p>
                </div>

                <button
                  type="button"
                  disabled={pack.tracked || trackingPack === pack.repo}
                  onClick={() => void handleTrackPack(pack.repo)}
                  className={`inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-md px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                    pack.tracked
                      ? "border border-ok/30 bg-ok-soft text-ok-ink"
                      : "btn-secondary"
                  }`}
                >
                  {pack.tracked ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Tracked
                    </>
                  ) : trackingPack === pack.repo ? (
                    "Indexing…"
                  ) : (
                    <>
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Add and index
                    </>
                  )}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
