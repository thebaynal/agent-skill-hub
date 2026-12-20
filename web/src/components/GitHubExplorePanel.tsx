import { useEffect, useState } from "react";
import {
  Check,
  ExternalLink,
  Globe,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Star
} from "lucide-react";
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
      onNotify(`Tracked & indexed "${repo}" (${res.summary.totalCount} total skills in catalog).`);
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
            <h2 className="flex items-center gap-2 text-base font-bold text-[#14161a]">
              <Globe className="h-4 w-4 text-[#6e7bf2]" />
              Search All of GitHub for Agent Skills
            </h2>
            <p className="text-xs text-[#5c6473]">
              Live-query any public GitHub skill repository or <code className="font-mono">SKILL.md</code> bundle—inspect,
              audit, and install directly to Claude, Codex, or Antigravity.
            </p>
          </div>
          {result && (
            <span
              className={`ceramic-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold ${
                result.authenticated ? "text-emerald-700" : "text-[#4b5563]"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${result.authenticated ? "bg-emerald-500" : "bg-[#f59e0b]"}`}
              />
              {result.authenticated ? "Code + Repo Search (Auth)" : "Live Repo Search"}
              {typeof result.rateLimitRemaining === "number" && (
                <span className="font-mono text-[10px] text-[#7c828f]">• {result.rateLimitRemaining} left</span>
              )}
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
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7c828f]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search any skill across all of GitHub (e.g. anti-slop, playwright, rust, stripe, nextjs)..."
              className="w-full rounded-xl border border-black/10 bg-white py-2.5 pl-10 pr-4 text-sm text-[#14161a] placeholder:text-[#9ca3af] focus:border-[#6e7bf2] focus:outline-none"
            />
          </div>
          <button
            disabled={loading}
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#14161a] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#2a2f3a] disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            {loading ? "Searching GitHub..." : "Search GitHub"}
          </button>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-[#7c828f]">Quick explore:</span>
          {QUICK_TOPICS.map((topic) => (
            <button
              key={topic}
              onClick={() => {
                setQuery(topic);
                void runSearch(topic);
              }}
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                query === topic
                  ? "border-[#6e7bf2] bg-[#6e7bf2]/15 text-[#4956d4]"
                  : "border-black/8 bg-white text-[#5c6473] hover:text-[#14161a]"
              }`}
            >
              {topic}
            </button>
          ))}
        </div>

        {result?.warning && (
          <div className="mt-3 rounded-xl border border-[#f59e0b]/30 bg-[#f59e0b]/10 px-3.5 py-2 text-[11px] text-[#92400e]">
            {result.warning}
          </div>
        )}
      </div>

      {loading ? (
        <div className="ceramic-card rounded-[20px] p-12 text-center text-sm text-[#5c6473]">
          <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-[#6e7bf2]" />
          Querying GitHub repositories and inspecting live SKILL.md bundles...
        </div>
      ) : result ? (
        <>
          {/* Matching GitHub Repos with one-click Track & Index */}
          {result.repos.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#6b7280]">
                Matching GitHub Skill Repositories ({result.repos.length})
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
                          className="inline-flex items-center gap-1 font-mono text-xs font-bold text-[#14161a] hover:text-[#4956d4]"
                        >
                          {repo.repo}
                          <ExternalLink className="h-3 w-3 opacity-60" />
                        </a>
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-[#f59e0b]/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#b45309]">
                          <Star className="h-2.5 w-2.5 fill-current" />
                          {repo.stars.toLocaleString()}
                        </span>
                        {typeof repo.skillCount === "number" && repo.skillCount > 0 && (
                          <span className="rounded-full bg-[#6e7bf2]/15 px-2 py-0.5 text-[10px] font-semibold text-[#4956d4]">
                            {repo.skillCount} SKILL.md
                          </span>
                        )}
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-[#5c6473]">{repo.description}</p>
                    </div>

                    <button
                      disabled={repo.tracked || trackingRepo === repo.repo}
                      onClick={() => void handleTrackRepo(repo.repo)}
                      className={`inline-flex shrink-0 items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                        repo.tracked
                          ? "border border-emerald-600/25 bg-emerald-500/12 text-emerald-700"
                          : "bg-[#6e7bf2] text-white hover:bg-[#5865e8] disabled:opacity-50"
                      }`}
                    >
                      {repo.tracked ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          Tracked
                        </>
                      ) : trackingRepo === repo.repo ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Indexing...
                        </>
                      ) : (
                        <>
                          <Plus className="h-3.5 w-3.5" />
                          Track & Index
                        </>
                      )}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Live Parsed SKILL.md Results (Directly Inspectable, Auditable, and Installable!) */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#6b7280]">
              Live Discovered Skills ({result.skills.length}) — Inspect, Audit & Install Directly
            </h3>
            {result.skills.length === 0 ? (
              <div className="ceramic-card rounded-[20px] p-10 text-center text-xs text-[#5c6473]">
                No SKILL.md files were detected in the top matching repositories for "{result.query}". Try clicking{" "}
                <strong>Track & Index</strong> on a repository above or refine your query.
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
