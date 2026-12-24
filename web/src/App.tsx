import { useCallback, useEffect, useRef, useState } from "react";
import { HelpCircle, RefreshCw } from "lucide-react";
import { api } from "./api";
import { BrandMark } from "./components/AiLogos";
import { GitHubExplorePanel } from "./components/GitHubExplorePanel";
import { ONBOARDING_STORAGE_KEY, OnboardingTourModal } from "./components/OnboardingTourModal";
import { OverviewDashboard } from "./components/OverviewDashboard";
import { SkillDetailDrawer } from "./components/SkillDetailDrawer";
import { SourcesPanel } from "./components/SourcesPanel";
import { SyncMatrix } from "./components/SyncMatrix";
import { TrustAuditModal } from "./components/TrustAuditModal";
import {
  ALL_AGENTS,
  ALL_CATEGORIES,
  type AgentId,
  type AgentSetupInfo,
  type SkillCategory,
  type SkillRecord,
  type SyncStatus
} from "./types";

export type ActiveView = "search" | "github" | "sync" | "sources";

function readInitialParams() {
  const params = new URLSearchParams(window.location.search);
  const rawView = params.get("view");
  const view: ActiveView =
    rawView === "github" || rawView === "sync" || rawView === "sources" || rawView === "search" ? rawView : "search";
  const q = params.get("q") ?? "";
  const rawCategory = params.get("category");
  const category: SkillCategory | "all" =
    rawCategory && (ALL_CATEGORIES as string[]).includes(rawCategory) ? (rawCategory as SkillCategory) : "all";
  const rawSource = params.get("source");
  const source =
    rawSource && ["all", "local", "git", "github", "registry"].includes(rawSource) ? rawSource : "all";
  const rawAgent = params.get("agent");
  const agent: AgentId | "" =
    rawAgent && (ALL_AGENTS as string[]).includes(rawAgent) ? (rawAgent as AgentId) : "";
  const installedOnly = params.get("installed") === "1";
  const syncFilter: SyncStatus | "" = params.get("sync") === "diverged" ? "diverged" : "";
  return { view, q, category, source, agent, installedOnly, syncFilter };
}

export function App() {
  const initial = useRef(readInitialParams()).current;

  const [view, setView] = useState<ActiveView>(initial.view);
  const [query, setQuery] = useState(initial.q);
  const [githubLiveQuery, setGithubLiveQuery] = useState(initial.q || "anti-slop");
  const [sourceFilter, setSourceFilter] = useState<string>(initial.source);
  const [categoryFilter, setCategoryFilter] = useState<SkillCategory | "all">(initial.category);
  const [agentFilter, setAgentFilter] = useState<AgentId | "">(initial.agent);
  const [installedOnly, setInstalledOnly] = useState(initial.installedOnly);
  const [syncFilter, setSyncFilter] = useState<SyncStatus | "">(initial.syncFilter);

  const [skills, setSkills] = useState<SkillRecord[]>([]);
  const [allSkills, setAllSkills] = useState<SkillRecord[]>([]);
  const [categoryCounts, setCategoryCounts] = useState<Partial<Record<SkillCategory, number>>>({});
  const [setupInfo, setSetupInfo] = useState<AgentSetupInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [selectedSkill, setSelectedSkill] = useState<SkillRecord | null>(null);
  const [drawerTab, setDrawerTab] = useState<"preview" | "edit" | "files" | "diff" | "audit">("preview");
  const [installModalSkill, setInstallModalSkill] = useState<SkillRecord | null>(null);
  const [showTour, setShowTour] = useState<boolean>(() => {
    try {
      return localStorage.getItem(ONBOARDING_STORAGE_KEY) !== "true";
    } catch {
      return false;
    }
  });
  const [toast, setToast] = useState<{ msg: string; tone: "ok" | "error" } | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);

  // Persist current view and active search filters in the URL
  useEffect(() => {
    const params = new URLSearchParams();
    if (view !== "search") params.set("view", view);
    if (query.trim()) params.set("q", query.trim());
    if (categoryFilter !== "all") params.set("category", categoryFilter);
    if (sourceFilter !== "all") params.set("source", sourceFilter);
    if (agentFilter) params.set("agent", agentFilter);
    if (installedOnly) params.set("installed", "1");
    if (syncFilter) params.set("sync", syncFilter);
    const qs = params.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, "", nextUrl);
  }, [view, query, categoryFilter, sourceFilter, agentFilter, installedOnly, syncFilter]);

  const notify = useCallback((msg: string, tone: "ok" | "error" = "ok") => {
    setToast({ msg, tone });
    setTimeout(() => {
      setToast((curr) => (curr?.msg === msg ? null : curr));
    }, 4500);
  }, []);

  const fetchSkills = useCallback(async () => {
    setLoading(true);
    try {
      const [filtered, unfiltered, setup] = await Promise.all([
        api.searchSkills({
          q: query,
          source: sourceFilter,
          category: categoryFilter,
          agent: agentFilter || undefined,
          installedOnly,
          syncStatus: syncFilter
        }),
        api.searchSkills({}),
        api.getSetupStatus()
      ]);
      const nextFiltered = filtered.results.map((r) => r.skill);
      const nextAll = unfiltered.results.map((r) => r.skill);
      setSkills(nextFiltered);
      setAllSkills(nextAll);
      if (unfiltered.categoryCounts) setCategoryCounts(unfiltered.categoryCounts);
      setSetupInfo(setup.agents);
      setSelectedSkill((prev) => (prev ? nextAll.find((s) => s.id === prev.id) ?? prev : null));
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setLoading(false);
    }
  }, [query, sourceFilter, categoryFilter, agentFilter, installedOnly, syncFilter, notify]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchSkills();
    }, 110);
    return () => clearTimeout(timer);
  }, [fetchSkills]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (
        e.key === "/" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        e.preventDefault();
        if (view !== "search") {
          setView("search");
          setTimeout(() => searchInputRef.current?.focus(), 0);
        } else {
          searchInputRef.current?.focus();
        }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [view]);

  async function handleRefresh(includeRemote: boolean) {
    setRefreshing(true);
    try {
      const summary = await api.refreshIndex(includeRemote, false);
      notify(`Indexed ${summary.totalCount} skills (${summary.localCount} local, ${summary.remoteCount} remote).`);
      await fetchSkills();
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setRefreshing(false);
    }
  }

  function handleSearchAllGitHub(q: string) {
    setGithubLiveQuery(q.trim() || "anti-slop");
    setView("github");
  }

  function handleResetFilters() {
    setQuery("");
    setSourceFilter("all");
    setCategoryFilter("all");
    setAgentFilter("");
    setInstalledOnly(false);
    setSyncFilter("");
  }

  const divergedCount = allSkills.filter((s) => s.sourceType === "local" && s.syncStatus === "diverged").length;
  const wiredAgentsCount = setupInfo.filter((s) => s.mcpConfigured).length;

  const navItems: Array<{ id: ActiveView; label: string; count?: number }> = [
    { id: "search", label: "skill-search" },
    { id: "github", label: "GitHub Live" },
    { id: "sync", label: "Sync & Diff", count: divergedCount || undefined },
    { id: "sources", label: "Sources & MCP" }
  ];

  return (
    <div className="min-h-screen bg-paper text-ink">
      {/* Full-bleed sticky top bar */}
      <header className="sticky top-0 z-30 border-b border-rule bg-paper/95 backdrop-blur-xs">
        <div className="mx-auto flex h-14 max-w-[1320px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-6">
            <button
              type="button"
              onClick={() => setView("search")}
              className="flex shrink-0 items-center gap-2 rounded-md py-1 text-left transition-colors hover:text-accent-deep"
              aria-label="skill-search home"
            >
              <BrandMark className="h-5 w-5" />
              <span className="font-[var(--font-display)] text-base font-semibold tracking-tight text-ink">
                skill-search
              </span>
            </button>

            <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
              {navItems.map((item) => {
                const active = view === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setView(item.id)}
                    aria-current={active ? "page" : undefined}
                    className={`relative inline-flex h-14 items-center gap-1.5 px-3 text-sm font-medium whitespace-nowrap transition-colors ${
                      active ? "text-ink" : "text-muted hover:text-ink"
                    }`}
                  >
                    <span>{item.label}</span>
                    {item.count ? (
                      <span className="rounded-sm bg-warn-soft px-1.5 py-0.5 text-[11px] font-medium text-warn-ink tabular-nums">
                        {item.count}
                      </span>
                    ) : null}
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-3 bottom-0 h-[2px] bg-accent"
                      />
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              disabled={refreshing}
              onClick={() => void handleRefresh(true)}
              className="btn-secondary inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium whitespace-nowrap"
              title="Re-scan local and remote skill catalogs"
              aria-label="Re-scan local and remote skill catalogs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin text-accent" : "text-ink-2"}`} aria-hidden="true" />
              <span className="hidden sm:inline">{refreshing ? "Syncing…" : "Refresh"}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowTour(true)}
              className="btn-secondary inline-flex h-8 w-8 items-center justify-center rounded-md text-ink-2 hover:text-ink"
              title="Open interactive walkthrough"
              aria-label="Open interactive walkthrough"
            >
              <HelpCircle className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setView("sources")}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-rule bg-paper-2 px-2.5 text-xs font-medium whitespace-nowrap text-ink-2 transition-colors hover:border-rule-2 hover:text-ink"
              title="Configure local stdio MCP server"
            >
              <span>MCP</span>
              <span className="font-mono text-[11px] font-medium text-ink tabular-nums">{wiredAgentsCount}/3</span>
            </button>
          </div>
        </div>

        {/* Mobile navigation row */}
        <nav
          aria-label="Mobile navigation"
          className="flex items-center justify-between border-t border-rule px-3 md:hidden"
        >
          {navItems.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                aria-current={active ? "page" : undefined}
                className={`relative inline-flex h-10 shrink-0 items-center gap-1 px-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  active ? "text-ink" : "text-muted hover:text-ink"
                }`}
              >
                <span>{item.label}</span>
                {item.count ? (
                  <span className="rounded-sm bg-warn-soft px-1 py-0.5 text-[11px] text-warn-ink tabular-nums">
                    {item.count}
                  </span>
                ) : null}
                {active && <span aria-hidden="true" className="absolute inset-x-1 bottom-0 h-[2px] bg-accent" />}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main full-bleed unenclosed content canvas */}
      <main id="main" className="mx-auto max-w-[1320px] px-4 py-7 sm:px-6 lg:px-8">
        {view === "search" ? (
          <OverviewDashboard
            skills={skills}
            allSkills={allSkills}
            categoryCounts={categoryCounts}
            setupInfo={setupInfo}
            loading={loading}
            query={query}
            sourceFilter={sourceFilter}
            categoryFilter={categoryFilter}
            agentFilter={agentFilter}
            installedOnly={installedOnly}
            syncFilter={syncFilter}
            searchInputRef={searchInputRef}
            onQueryChange={setQuery}
            onSourceChange={setSourceFilter}
            onCategoryChange={setCategoryFilter}
            onAgentChange={setAgentFilter}
            onInstalledOnlyChange={setInstalledOnly}
            onSyncFilterChange={setSyncFilter}
            onResetFilters={handleResetFilters}
            onSearchGitHub={handleSearchAllGitHub}
            onOpenSync={() => setView("sync")}
            onInspect={(s, tab = "preview") => {
              setSelectedSkill(s);
              setDrawerTab(tab);
            }}
            onInstallClick={(s) => setInstallModalSkill(s)}
          />
        ) : view === "github" ? (
          <GitHubExplorePanel
            initialQuery={githubLiveQuery}
            onInspect={(s, tab = "preview") => {
              setSelectedSkill(s);
              setDrawerTab(tab);
            }}
            onInstallClick={(s) => setInstallModalSkill(s)}
            onRepoTracked={fetchSkills}
            onNotify={notify}
          />
        ) : view === "sync" ? (
          <SyncMatrix
            skills={allSkills}
            onRefresh={fetchSkills}
            onInspect={(s, tab) => {
              setSelectedSkill(s);
              setDrawerTab(tab);
            }}
            onNotify={notify}
          />
        ) : (
          <SourcesPanel onRefreshed={fetchSkills} onNotify={notify} />
        )}
      </main>

      {selectedSkill && (
        <SkillDetailDrawer
          skill={selectedSkill}
          initialTab={drawerTab}
          onClose={() => setSelectedSkill(null)}
          onRefresh={fetchSkills}
          onInstallClick={(s) => setInstallModalSkill(s)}
          onNotify={notify}
        />
      )}

      {installModalSkill && (
        <TrustAuditModal
          skill={installModalSkill}
          onClose={() => setInstallModalSkill(null)}
          onInstalled={fetchSkills}
          onNotify={notify}
        />
      )}

      {showTour && (
        <OnboardingTourModal onClose={() => setShowTour(false)} onNavigate={(nextView) => setView(nextView)} />
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 max-w-md rounded-md border px-4 py-2.5 text-xs font-medium shadow-lg ${
            toast.tone === "error"
              ? "border-danger/35 bg-danger-soft text-danger-ink"
              : "border-graphite-2 bg-graphite text-graphite-ink"
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
