import { useEffect, useState } from "react";
import { Check, ExternalLink, Globe, Loader2, Plus, Search, Sparkles, Star } from "lucide-react";
import { api } from "../api";
import type { LiveGitHubSearchResult, SkillRecord } from "../types";
import { SkillCard } from "./SkillCard";

interface GitHubExplorePanelProps {
  initialQuery?: string;
  onInspect: (skill: SkillRecord, tab?: "preview" | "edit" | "files" | "diff" | "audit") => void;
  onInstallClick: (skill: SkillRecord) => void;
  onRepoTracked: () => Promise<void>;
  onNotify: (msg: string, tone?: "ok" | "error") => void;
}

const QUICK_TOPICS = [
  "anti-slop",
  "humanizer",
  "frontend-design",
  "code-review",
  "tdd",
  "playwright",
  "typescript",
  "python",
  "rust",
  "docker",
  "security",
  "supabase"
];

export function GitHubExplorePanel({
  initialQuery = "",
  onInspect,
  onInstallClick,
  onRepoTracked,
  onNotify
}: GitHubExplorePanelProps) {
  const [query, setQuery] = useState(initialQuery || "anti-slop");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<LiveGitHubSearchResult | null>(null);
  const [trackingRepo, setTrackingRepo] = useState<string | null>(null);

  async function runSearch(q: string) {
    setLoading(true);
    try {
      const res = await api.searchGitHubLive(q, 24);
      setResult(res);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const q = initialQuery || "anti-slop";
    setQuery(q);
    void runSearch(q);
  }, [initialQuery]);

  async function handleTrackRepo(repo: string) {
    setTrackingRepo(repo);
    try {
      const res = await api.trackAndIndexGitHubRepo(repo);
      onNotify(`Tracked and indexed "${repo}" (${res.summary.totalCount} total skills in catalog).`);
      setResult((prev) =>
        prev
          ? {
              ...prev,
              repos: prev.repos.map((r) => (r.repo === repo ? { ...r, tracked: true } : r))
            }
          : prev
      );
      await onRepoTracked();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setTrackingRepo(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* Live GitHub Search Box */}
      <div className="ceramic-card rounded-[22px] p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-ink">
              <Globe className="h-4 w-4 text-accent" aria-hidden="true" />
              Search all of GitHub for agent skills
            </h2>
            <p className="text-xs text-ink-2">
              Live-query any public GitHub skill repository or <code className="font-mono">SKILL.md</code> bundle to
              inspect, audit, and install directly to Claude, Codex, or Antigravity.
            </p>
          </div>
          {result && (
            <span
              role="status"
              className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                result.authenticated ? "bg-ok-soft text-ok-ink" : "bg-surface-well text-ink-2"
              }`}
            >
              {result.authenticated ? "Code and repo search (auth)" : "Live repo search"}
              {typeof result.rateLimitRemaining === "number" ? ` (${result.rateLimitRemaining} left)` : ""}
            </span>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runSearch(query);
          }}
          className="flex flex-wrap gap-2"
        >
          <div className="relative min-w-[240px] flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              aria-label="Search public GitHub skills"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="anti-slop, playwright, rust, stripe, nextjs…"
              className="w-full rounded-xl border border-field bg-surface-raised py-2.5 pl-10 pr-4 text-sm text-ink placeholder:text-muted"
            />
          </div>
          <button
            disabled={loading}
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-ink px-5 py-2.5 text-xs font-semibold whitespace-nowrap text-on-accent transition-colors hover:bg-ink-2"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {loading ? "Searching GitHub…" : "Search GitHub"}
          </button>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-muted">Quick explore:</span>
          {QUICK_TOPICS.map((topic) => (
            <button
              key={topic}
              type="button"
              onClick={() => {
                setQuery(topic);
                void runSearch(topic);
              }}
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                query === topic
                  ? "border-accent bg-accent-soft text-accent-ink"
                  : "border-rule bg-surface-raised text-ink-2 hover:text-ink"
              }`}
            >
              {topic}
            </button>
          ))}
        </div>

        {result?.warning && (
          <div className="mt-3 rounded-xl bg-amber-soft px-3.5 py-2 text-[11px] text-amber-ink">{result.warning}</div>
        )}
      </div>

      {loading ? (
        <div className="ceramic-card rounded-[20px] p-12 text-center text-sm text-ink-2">
          <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-accent" aria-hidden="true" />
          Querying GitHub repositories and inspecting live SKILL.md bundles…
        </div>
      ) : result ? (
        <>
          {result.repos.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="text-xs font-semibold text-ink-2">
                Matching GitHub skill repositories ({result.repos.length})
              </h3>
              <div className="grid gap-3 md:grid-cols-2">
                {result.repos.map((repo) => (
                  <div
                    key={repo.repo}
                    className="ceramic-card flex items-start justify-between gap-3 rounded-2xl p-3.5"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={repo.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-xs font-bold text-ink transition-colors hover:text-accent-ink"
                        >
                          {repo.repo}
                          <ExternalLink className="h-3 w-3 opacity-70" aria-hidden="true" />
                        </a>
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-soft px-2 py-0.5 text-[11px] font-semibold text-amber-ink tabular-nums">
                          <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                          {repo.stars.toLocaleString()}
                        </span>
                        {typeof repo.skillCount === "number" && repo.skillCount > 0 && (
                          <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent-ink tabular-nums">
                            {repo.skillCount} SKILL.md
                          </span>
                        )}
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-ink-2">{repo.description}</p>
                    </div>

                    <button
                      type="button"
                      disabled={repo.tracked || trackingRepo === repo.repo}
                      onClick={() => void handleTrackRepo(repo.repo)}
                      className={`inline-flex shrink-0 items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                        repo.tracked
                          ? "border border-ok/30 bg-ok-soft text-ok-ink"
                          : "bg-accent text-on-accent hover:bg-accent-strong"
                      }`}
                    >
                      {repo.tracked ? (
                        <>
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Tracked
                        </>
                      ) : trackingRepo === repo.repo ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          Indexing…
                        </>
                      ) : (
                        <>
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          Track and index
                        </>
                      )}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold text-ink-2">
              Live discovered skills ({result.skills.length}): inspect, audit, and install directly
            </h3>
            {result.skills.length === 0 ? (
              <div className="ceramic-card rounded-[20px] p-10 text-center text-xs text-ink-2">
                No SKILL.md files were detected in the top matching repositories for “{result.query}”. Track a repository
                above or refine your query.
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {result.skills.map((skill) => (
                  <SkillCard
                    key={skill.id}
                    skill={skill}
                    onInspect={onInspect}
                    onInstallClick={onInstallClick}
                  />
                ))}
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
