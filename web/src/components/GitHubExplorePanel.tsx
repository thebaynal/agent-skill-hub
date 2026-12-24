import { useEffect, useState } from "react";
import { Check, ExternalLink, Globe, Loader2, Plus, Search, Star } from "lucide-react";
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
    <div className="space-y-7">
      {/* Unenclosed search header */}
      <div className="space-y-4 border-b border-rule pb-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold text-ink sm:text-[28px]">GitHub Live</h1>
            <p className="text-sm text-muted">
              Query public GitHub repositories and <code className="font-mono text-ink-2">SKILL.md</code> bundles live
              to inspect, audit, and install directly.
            </p>
          </div>
          {result && (
            <span
              role="status"
              className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                result.authenticated ? "text-ok-ink" : "text-muted"
              }`}
            >
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{result.authenticated ? "Code and repo search (authenticated)" : "Live repo search"}</span>
              {typeof result.rateLimitRemaining === "number" ? (
                <span className="font-mono text-[11px] tabular-nums">({result.rateLimitRemaining} left)</span>
              ) : null}
            </span>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runSearch(query);
          }}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              aria-label="Search public GitHub skills"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="anti-slop, playwright, rust, stripe, nextjs…"
              className="h-10 w-full rounded-md border border-rule-2 bg-key-face pl-9 pr-4 text-sm text-ink placeholder:text-muted transition-colors focus:border-accent"
            />
          </div>
          <button
            disabled={loading}
            type="submit"
            className="btn-primary inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-md px-5 text-xs font-medium whitespace-nowrap"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {loading ? "Searching GitHub…" : "Search GitHub"}
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-muted">Topics:</span>
          {QUICK_TOPICS.map((topic) => (
            <button
              key={topic}
              type="button"
              onClick={() => {
                setQuery(topic);
                void runSearch(topic);
              }}
              className={`h-7 rounded-md border px-2 text-xs font-medium transition-colors ${
                query === topic
                  ? "border-accent bg-accent-wash text-accent-deep"
                  : "border-rule bg-paper text-ink-2 hover:border-rule-2 hover:text-ink"
              }`}
            >
              {topic}
            </button>
          ))}
        </div>

        {result?.warning && (
          <div className="rounded-md border border-warn/35 bg-warn-soft px-3.5 py-2 text-xs text-warn-ink">
            {result.warning}
          </div>
        )}
      </div>

      {loading ? (
        <div aria-busy="true" aria-label="Searching GitHub" className="divide-y divide-rule border-y border-rule">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="flex items-center justify-between gap-4 py-4">
              <div className="min-w-0 flex-1 space-y-2">
                <div className="h-4 w-56 animate-pulse rounded-xs bg-paper-3" />
                <div className="h-3 w-96 max-w-full animate-pulse rounded-xs bg-paper-2" />
              </div>
              <div className="h-8 w-28 animate-pulse rounded-md bg-paper-2" />
            </div>
          ))}
        </div>
      ) : result ? (
        <>
          {result.repos.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-ink">
                Matching repositories <span className="font-mono text-xs font-normal text-muted">({result.repos.length})</span>
              </h2>
              <div className="divide-y divide-rule border-y border-rule">
                {result.repos.map((repo) => (
                  <div
                    key={repo.repo}
                    className="flex flex-col justify-between gap-3 py-3.5 transition-colors hover:bg-paper-2/60 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <a
                          href={repo.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-xs font-medium text-ink underline decoration-rule-2 underline-offset-2 transition-colors hover:text-accent-deep hover:decoration-accent"
                        >
                          {repo.repo}
                          <ExternalLink className="h-3 w-3 opacity-70" aria-hidden="true" />
                        </a>
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-ink-2 tabular-nums">
                          <Star className="h-3 w-3 text-muted" aria-hidden="true" />
                          {repo.stars.toLocaleString()}
                        </span>
                        {typeof repo.skillCount === "number" && repo.skillCount > 0 && (
                          <span className="rounded-sm border border-accent/30 bg-accent-wash px-1.5 py-0.5 font-mono text-[11px] text-accent-deep tabular-nums">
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
                      className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                        repo.tracked
                          ? "border border-ok/30 bg-ok-soft text-ok-ink"
                          : "btn-secondary"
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

          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-ink">
              Discovered skills <span className="font-mono text-xs font-normal text-muted">({result.skills.length})</span>
            </h2>
            {result.skills.length === 0 ? (
              <div className="border-y border-rule py-10 text-center text-xs text-muted">
                No SKILL.md files were detected in the top matching repositories for "{result.query}". Track a
                repository above or refine your query.
              </div>
            ) : (
              <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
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
