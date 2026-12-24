import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRightLeft,
  BarChart3,
  FolderGit2,
  Globe,
  HelpCircle,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal
} from "lucide-react";
import { api } from "./api";
import { BrandMark } from "./components/AiLogos";
import { GitHubExplorePanel } from "./components/GitHubExplorePanel";
import { ONBOARDING_STORAGE_KEY, OnboardingTourModal } from "./components/OnboardingTourModal";
import { OverviewDashboard } from "./components/OverviewDashboard";
import { SkillCard } from "./components/SkillCard";
import { SkillDetailDrawer } from "./components/SkillDetailDrawer";
import { SourcesPanel } from "./components/SourcesPanel";
import { SyncMatrix } from "./components/SyncMatrix";
import { TrustAuditModal } from "./components/TrustAuditModal";
import {
  AGENT_META,
  ALL_AGENTS,
  ALL_CATEGORIES,
  CATEGORY_META,
  type AgentId,
  type AgentSetupInfo,
  type SkillCategory,
  type SkillRecord,
  type SyncStatus
} from "./types";

type ActiveView = "overview" | "catalog" | "github" | "sync" | "sources";

const VIEW_TITLES: Record<ActiveView, string> = {
  overview: "General overview",
  catalog: "Skill catalog",
  github: "GitHub global search",
  sync: "Agent sync matrix",
  sources: "Sources and MCP"
};

export function App() {
  const [view, setView] = useState<ActiveView>("overview");
  const [query, setQuery] = useState("");
  const [githubLiveQuery, setGithubLiveQuery] = useState("anti-slop");
  const [sourceFilter, setSourceFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<SkillCategory | "all">("all");
  const [agentFilter, setAgentFilter] = useState<string>("");
  const [installedOnly, setInstalledOnly] = useState(false);
  const [syncFilter, setSyncFilter] = useState<SyncStatus | "">("");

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
    }, 120);
    return () => clearTimeout(timer);
  }, [fetchSkills]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "/" && document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "TEXTAREA") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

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

  function handleOpenCatalogWithFilter(filter?: { source?: string; agent?: AgentId; category?: SkillCategory }) {
    setSourceFilter(filter?.source ?? "all");
    setCategoryFilter(filter?.category ?? "all");
    setAgentFilter(filter?.agent ?? "");
    setInstalledOnly(false);
    setSyncFilter("");
    setView("catalog");
  }

  function handleSearchAllGitHub(q: string) {
    setGithubLiveQuery(q.trim() || "anti-slop");
    setView("github");
  }

  const divergedCount = allSkills.filter((s) => s.sourceType === "local" && s.syncStatus === "diverged").length;
  const wiredAgentsCount = setupInfo.filter((s) => s.mcpConfigured).length;

  const railItems: Array<{ id: ActiveView; label: string; icon: typeof BarChart3; badge?: number }> = [
    { id: "overview", label: "General overview", icon: BarChart3 },
    { id: "catalog", label: "Skill catalog", icon: Search },
    { id: "github", label: "Search all of GitHub", icon: Globe },
    { id: "sync", label: "Agent sync and diff", icon: ArrowRightLeft, badge: divergedCount || undefined },
    { id: "sources", label: "Sources and MCP setup", icon: FolderGit2 }
  ];

  return (
    <div className="min-h-screen p-3 sm:p-5 lg:p-6">
      <div className="ceramic-shell mx-auto min-h-[calc(100vh-3rem)] max-w-[1400px] rounded-[28px] border border-surface-raised/80 p-4 sm:p-6">
        {/* TOP HEADER BAR */}
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <button
              type="button"
              onClick={() => setView("overview")}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors hover:bg-surface-raised/70"
              title="skill-search overview"
              aria-label="skill-search overview"
            >
              <BrandMark className="h-7 w-7" />
            </button>
            <h1 className="min-w-0 text-2xl font-bold tracking-tight text-ink">{VIEW_TITLES[view]}</h1>
          </div>

          {/* Inline Search Input */}
          <div className="relative w-full max-w-sm flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              aria-label="Search skills, anti-slop, or repositories"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (e.target.value.trim() && view !== "catalog") {
                  setView("catalog");
                }
              }}
              placeholder="Search skills, anti-slop, or repos… (/)"
              className="w-full rounded-xl border border-transparent bg-surface-raised/55 py-2 pl-10 pr-4 text-sm text-ink placeholder:text-muted transition-colors focus:border-field focus:bg-surface-raised"
            />
          </div>

          {/* Right Quick Action Pills */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={refreshing}
              onClick={() => void handleRefresh(true)}
              className="ceramic-pill flex h-10 w-10 items-center justify-center rounded-full text-ink-2 transition-colors hover:bg-surface hover:text-ink"
              title="Sync local and remote skill catalogs"
              aria-label="Sync local and remote skill catalogs"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin text-accent" : ""}`} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setShowTour(true)}
              className="ceramic-pill flex h-10 w-10 items-center justify-center rounded-full text-ink-2 transition-colors hover:bg-surface hover:text-ink"
              title="Open interactive walkthrough tutorial"
              aria-label="Open interactive walkthrough tutorial"
            >
              <HelpCircle className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setView("sync")}
              className="ceramic-pill relative flex h-10 w-10 items-center justify-center rounded-full text-ink-2 transition-colors hover:bg-surface hover:text-ink"
              title="Cross-agent sync and trust guard"
              aria-label="Cross-agent sync and trust guard"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              {divergedCount > 0 && (
                <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-amber" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setView("sources")}
              className="ceramic-pill flex items-center gap-2.5 rounded-full py-1.5 pl-2 pr-3.5 text-left transition-colors hover:bg-surface"
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-ink text-[11px] font-bold text-on-accent tabular-nums">
                {wiredAgentsCount}/3
              </div>
              <div className="hidden sm:block">
                <div className="text-[11px] font-medium leading-tight text-muted">Local MCP hub</div>
                <div className="text-xs font-bold leading-tight text-ink">skill-search</div>
              </div>
            </button>
          </div>
        </header>

        {/* BODY SHELL: Floating Left Icon Rail + Main Content */}
        <div className="flex flex-col gap-5 md:flex-row">
          <aside aria-label="Primary navigation" className="flex shrink-0 flex-row items-center gap-2 md:w-12 md:flex-col md:pt-1">
            {railItems.map((item) => {
              const Icon = item.icon;
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setView(item.id)}
                  title={item.label}
                  aria-label={item.label}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex h-11 w-11 items-center justify-center rounded-2xl transition-colors ${
                    active
                      ? "bg-surface-raised text-ink shadow-md"
                      : "text-muted hover:bg-surface-raised/60 hover:text-ink"
                  }`}
                >
                  <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                  {item.badge ? (
                    <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber px-1 text-[11px] font-bold text-ink tabular-nums">
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </aside>

          <main id="main" className="min-w-0 flex-1">
            {view === "overview" ? (
              <OverviewDashboard
                skills={allSkills}
                setupInfo={setupInfo}
                refreshing={refreshing}
                onRefresh={() => void handleRefresh(true)}
                onInspect={(s, tab = "preview") => {
                  setSelectedSkill(s);
                  setDrawerTab(tab);
                }}
                onOpenCatalog={handleOpenCatalogWithFilter}
                onOpenSync={() => setView("sync")}
                onOpenSources={() => setView("sources")}
              />
            ) : view === "catalog" ? (
              <div className="space-y-4">
                {/* Category Tabs + Filter Strip */}
                <div className="ceramic-card space-y-3 rounded-[20px] p-4">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCategoryFilter("all")}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                        categoryFilter === "all"
                          ? "border-ink bg-ink text-on-accent"
                          : "border-rule bg-surface-raised text-ink-2 hover:text-ink"
                      }`}
                    >
                      All categories
                      <span className="text-[11px] tabular-nums opacity-80">{allSkills.length}</span>
                    </button>
                    {ALL_CATEGORIES.map((cat) => {
                      const meta = CATEGORY_META[cat];
                      const count = categoryCounts[cat] ?? 0;
                      const active = categoryFilter === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setCategoryFilter(active ? "all" : cat)}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                            active
                              ? `${meta.pillClass} ring-2 ring-ink/15`
                              : "border-rule bg-surface-raised text-ink-2 hover:text-ink"
                          }`}
                        >
                          <span>{meta.label}</span>
                          <span className="text-[11px] tabular-nums opacity-75">{count}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-rule/70 pt-3 text-xs">
                    <span className="inline-flex items-center gap-1 font-semibold text-ink-2">
                      <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                      Source:
                    </span>
                    {[
                      { id: "all", label: "All" },
                      { id: "local", label: "Local" },
                      { id: "git", label: "Team Git" },
                      { id: "github", label: "GitHub" },
                      { id: "registry", label: "Registry" }
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSourceFilter(opt.id)}
                        className={`rounded-xl border px-2.5 py-1 font-semibold whitespace-nowrap transition-colors ${
                          sourceFilter === opt.id
                            ? "border-ink bg-surface-well text-ink"
                            : "border-rule bg-surface-raised text-ink-2 hover:text-ink"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}

                    <span className="ml-1 font-semibold text-ink-2">Agent:</span>
                    <button
                      type="button"
                      onClick={() => setAgentFilter("")}
                      className={`rounded-xl border px-2.5 py-1 font-semibold whitespace-nowrap transition-colors ${
                        agentFilter === ""
                          ? "border-accent bg-accent-soft text-accent-ink"
                          : "border-rule bg-surface-raised text-ink-2 hover:text-ink"
                      }`}
                    >
                      Any
                    </button>
                    {ALL_AGENTS.map((a) => (
                      <button
                        key={a}
                        type="button"
                        onClick={() => setAgentFilter(agentFilter === a ? "" : a)}
                        className={`rounded-xl border px-2.5 py-1 font-semibold whitespace-nowrap transition-colors ${
                          agentFilter === a
                            ? AGENT_META[a].badgeClass
                            : "border-rule bg-surface-raised text-ink-2 hover:text-ink"
                        }`}
                      >
                        {AGENT_META[a].short}
                      </button>
                    ))}

                    <label className="ml-auto flex cursor-pointer items-center gap-1.5 font-medium text-ink-2">
                      <input
                        type="checkbox"
                        checked={installedOnly}
                        onChange={(e) => setInstalledOnly(e.target.checked)}
                        className="rounded border-field accent-accent"
                      />
                      Installed only
                    </label>

                    <button
                      type="button"
                      onClick={() => setSyncFilter(syncFilter === "diverged" ? "" : "diverged")}
                      className={`rounded-xl border px-2.5 py-1 font-semibold whitespace-nowrap transition-colors ${
                        syncFilter === "diverged"
                          ? "border-amber/45 bg-amber-soft text-amber-ink"
                          : "border-rule bg-surface-raised text-ink-2 hover:text-ink"
                      }`}
                    >
                      Diverged
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        handleSearchAllGitHub(query || (categoryFilter === "anti-slop" ? "anti-slop" : ""))
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-3 py-1 font-semibold whitespace-nowrap text-on-accent transition-colors hover:bg-accent-strong"
                    >
                      <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                      {query ? `Search GitHub for “${query}”` : "Search all of GitHub"}
                    </button>
                  </div>
                </div>

                {loading ? (
                  <div className="py-12 text-center text-sm text-ink-2">Searching skills…</div>
                ) : skills.length === 0 ? (
                  <div className="ceramic-card rounded-[20px] p-12 text-center">
                    <p className="text-sm font-semibold text-ink">No matching skills in your local catalog.</p>
                    <p className="mt-1 text-xs text-muted">
                      Search all public GitHub skill repositories live, or refresh your remote catalogs.
                    </p>
                    <button
                      type="button"
                      onClick={() => handleSearchAllGitHub(query || "agent-skills")}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-ink px-4 py-2 text-xs font-semibold whitespace-nowrap text-on-accent transition-colors hover:bg-ink-2"
                    >
                      <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                      Search all of GitHub for “{query || "agent-skills"}”
                    </button>
                  </div>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {skills.map((skill) => (
                      <SkillCard
                        key={skill.id}
                        skill={skill}
                        onInspect={(s, tab = "preview") => {
                          setSelectedSkill(s);
                          setDrawerTab(tab);
                        }}
                        onInstallClick={(s) => setInstallModalSkill(s)}
                      />
                    ))}
                  </div>
                )}
              </div>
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
        </div>
      </div>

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
          className={`fixed bottom-5 right-5 z-50 max-w-md rounded-2xl border px-4 py-3 text-xs font-semibold shadow-2xl ${
            toast.tone === "error"
              ? "border-danger/40 bg-danger-soft text-danger-ink"
              : "border-ink bg-ink text-on-accent"
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
