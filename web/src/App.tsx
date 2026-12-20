import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRightLeft,
  ArrowUpRight,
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
  sources: "Sources & MCP"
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
    { id: "sync", label: "Agent sync & diff", icon: ArrowRightLeft, badge: divergedCount || undefined },
    { id: "sources", label: "Sources & MCP setup", icon: FolderGit2 }
  ];

  return (
    <div className="min-h-screen p-3 sm:p-5 lg:p-6">
      <div className="ceramic-shell mx-auto min-h-[calc(100vh-3rem)] max-w-[1400px] rounded-[28px] border border-white/80 p-4 sm:p-6">
        {/* TOP HEADER BAR */}
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <button
              onClick={() => setView("overview")}
              className="flex h-10 w-10 items-center justify-center rounded-xl transition hover:bg-white/60"
              title="skill-search overview"
            >
              <BrandMark className="h-7 w-7" />
            </button>
            <h1 className="text-2xl font-bold tracking-tight text-[#14161a]">{VIEW_TITLES[view]}</h1>
          </div>

          {/* Inline Search Input */}
          <div className="relative w-full max-w-sm flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7c828f]" />
            <input
              ref={searchInputRef}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (e.target.value.trim() && view !== "catalog") {
                  setView("catalog");
                }
              }}
              placeholder='Search skills, anti-slop, or repos... ("/")'
              className="w-full rounded-xl bg-transparent py-2 pl-10 pr-4 text-sm text-[#14161a] placeholder:text-[#868c99] transition focus:bg-white/80 focus:shadow-xs focus:outline-none"
            />
          </div>

          {/* Right Quick Action Pills */}
          <div className="flex items-center gap-2">
            <button
              disabled={refreshing}
              onClick={() => void handleRefresh(true)}
              className="ceramic-pill flex h-10 w-10 items-center justify-center rounded-full text-[#374151] transition hover:bg-white hover:text-[#14161a] disabled:opacity-50"
              title="Sync local & remote skill catalogs"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin text-[#6e7bf2]" : ""}`} />
            </button>

            <button
              onClick={() => setShowTour(true)}
              className="ceramic-pill flex h-10 w-10 items-center justify-center rounded-full text-[#374151] transition hover:bg-white hover:text-[#14161a]"
              title="Open interactive walkthrough tutorial"
            >
              <HelpCircle className="h-4 w-4" />
            </button>

            <button
              onClick={() => setView("sync")}
              className="ceramic-pill relative flex h-10 w-10 items-center justify-center rounded-full text-[#374151] transition hover:bg-white hover:text-[#14161a]"
              title="Cross-agent sync & trust guard"
            >
              <ShieldCheck className="h-4 w-4" />
              {divergedCount > 0 && (
                <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#f59e0b]" />
              )}
            </button>

            <button
              onClick={() => setView("sources")}
              className="ceramic-pill flex items-center gap-2.5 rounded-full py-1.5 pl-2 pr-3.5 text-left transition hover:bg-white"
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#14161a] text-[11px] font-bold text-white">
                {wiredAgentsCount}/3
              </div>
              <div className="hidden sm:block">
                <div className="text-[10px] font-medium leading-tight text-[#7c828f]">Local MCP Hub</div>
                <div className="text-xs font-bold leading-tight text-[#14161a]">skill-search</div>
              </div>
            </button>
          </div>
        </header>

        {/* BODY SHELL: Floating Left Icon Rail + Main Content */}
        <div className="flex flex-col gap-5 md:flex-row">
          {/* Left Floating Icon Rail */}
          <aside className="flex shrink-0 flex-row items-center gap-2 md:w-12 md:flex-col md:pt-1">
            {railItems.map((item) => {
              const Icon = item.icon;
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setView(item.id)}
                  title={item.label}
                  className={`relative flex h-11 w-11 items-center justify-center rounded-2xl transition ${
                    active
                      ? "bg-white text-[#14161a] shadow-[0_8px_20px_rgba(15,23,42,0.09)]"
                      : "text-[#6b7280] hover:bg-white/60 hover:text-[#14161a]"
                  }`}
                >
                  <Icon className="h-[18px] w-[18px]" />
                  {item.badge ? (
                    <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#f59e0b] px-1 text-[9px] font-bold text-white">
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </aside>

          {/* Active Workspace Canvas */}
          <main className="min-w-0 flex-1">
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
                      onClick={() => setCategoryFilter("all")}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                        categoryFilter === "all"
                          ? "border-[#14161a] bg-[#14161a] text-white"
                          : "border-black/8 bg-white text-[#4b5563] hover:text-[#14161a]"
                      }`}
                    >
                      All Categories
                      <span className="font-mono text-[10px] opacity-75">{allSkills.length}</span>
                    </button>
                    {ALL_CATEGORIES.map((cat) => {
                      const meta = CATEGORY_META[cat];
                      const count = categoryCounts[cat] ?? 0;
                      const active = categoryFilter === cat;
                      return (
                        <button
                          key={cat}
                          onClick={() => setCategoryFilter(active ? "all" : cat)}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                            active
                              ? `${meta.pillClass} ring-2 ring-black/10`
                              : "border-black/8 bg-white text-[#4b5563] hover:text-[#14161a]"
                          }`}
                        >
                          <span>{meta.label}</span>
                          <span className="font-mono text-[10px] opacity-70">{count}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-black/[0.06] pt-3 text-xs">
                    <span className="inline-flex items-center gap-1 font-semibold text-[#5c6473]">
                      <SlidersHorizontal className="h-3.5 w-3.5" />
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
                        onClick={() => setSourceFilter(opt.id)}
                        className={`rounded-xl px-2.5 py-1 font-semibold transition ${
                          sourceFilter === opt.id
                            ? "bg-[#14161a] text-white"
                            : "border border-black/8 bg-white text-[#4b5563] hover:text-[#14161a]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}

                    <span className="ml-1 font-semibold text-[#5c6473]">Agent:</span>
                    <button
                      onClick={() => setAgentFilter("")}
                      className={`rounded-xl px-2.5 py-1 font-semibold ${
                        agentFilter === ""
                          ? "bg-[#6e7bf2] text-white"
                          : "border border-black/8 bg-white text-[#4b5563] hover:text-[#14161a]"
                      }`}
                    >
                      Any
                    </button>
                    {ALL_AGENTS.map((a) => (
                      <button
                        key={a}
                        onClick={() => setAgentFilter(agentFilter === a ? "" : a)}
                        className={`rounded-xl border px-2.5 py-1 font-semibold transition ${
                          agentFilter === a
                            ? AGENT_META[a].badgeClass
                            : "border-black/8 bg-white text-[#4b5563] hover:text-[#14161a]"
                        }`}
                      >
                        {AGENT_META[a].short}
                      </button>
                    ))}

                    <label className="ml-auto flex cursor-pointer items-center gap-1.5 font-medium text-[#374151]">
                      <input
                        type="checkbox"
                        checked={installedOnly}
                        onChange={(e) => setInstalledOnly(e.target.checked)}
                        className="rounded border-black/20"
                      />
                      Installed only
                    </label>

                    <button
                      onClick={() => setSyncFilter(syncFilter === "diverged" ? "" : "diverged")}
                      className={`rounded-xl border px-2.5 py-1 font-semibold ${
                        syncFilter === "diverged"
                          ? "border-[#f59e0b]/45 bg-[#f59e0b]/18 text-[#b45309]"
                          : "border-black/8 bg-white text-[#4b5563] hover:text-[#14161a]"
                      }`}
                    >
                      Diverged
                    </button>

                    <button
                      onClick={() =>
                        handleSearchAllGitHub(query || (categoryFilter === "anti-slop" ? "anti-slop" : ""))
                      }
                      className="inline-flex items-center gap-1 rounded-xl bg-[#6e7bf2] px-3 py-1 font-semibold text-white transition hover:bg-[#5865e8]"
                    >
                      <Globe className="h-3.5 w-3.5" />
                      {query ? `Search GitHub for "${query}"` : "Search all of GitHub"}
                      <ArrowUpRight className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                {loading ? (
                  <div className="py-12 text-center text-sm text-[#5c6473]">Searching skills...</div>
                ) : skills.length === 0 ? (
                  <div className="ceramic-card rounded-[20px] p-12 text-center">
                    <p className="text-sm font-semibold text-[#14161a]">No matching skills in your local catalog.</p>
                    <p className="mt-1 text-xs text-[#6b7280]">
                      Try searching all public GitHub skill repositories live, or sync your remote catalogs.
                    </p>
                    <button
                      onClick={() => handleSearchAllGitHub(query || "agent-skills")}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#14161a] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2a2f3a]"
                    >
                      <Globe className="h-3.5 w-3.5" />
                      Search All of GitHub for "{query || "agent-skills"}"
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
        <OnboardingTourModal
          onClose={() => setShowTour(false)}
          onNavigate={(nextView) => setView(nextView)}
        />
      )}

      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 max-w-md rounded-2xl border px-4 py-3 text-xs font-semibold shadow-2xl ${
            toast.tone === "error"
              ? "border-rose-300 bg-rose-50 text-rose-900"
              : "border-white bg-[#14161a] text-white"
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
