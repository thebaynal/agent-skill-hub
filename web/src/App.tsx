import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRightLeft,
  Layers,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck
} from "lucide-react";
import { api } from "./api";
import { SkillCard } from "./components/SkillCard";
import { SkillDetailDrawer } from "./components/SkillDetailDrawer";
import { SourcesPanel } from "./components/SourcesPanel";
import { SyncMatrix } from "./components/SyncMatrix";
import { TrustAuditModal } from "./components/TrustAuditModal";
import { AGENT_META, ALL_AGENTS, type SkillRecord, type SyncStatus } from "./types";

type ActiveView = "catalog" | "sync" | "sources";

export function App() {
  const [view, setView] = useState<ActiveView>("catalog");
  const [query, setQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState<string>("all");
  const [agentFilter, setAgentFilter] = useState<string>("");
  const [installedOnly, setInstalledOnly] = useState(false);
  const [syncFilter, setSyncFilter] = useState<SyncStatus | "">("");

  const [skills, setSkills] = useState<SkillRecord[]>([]);
  const [allSkills, setAllSkills] = useState<SkillRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [selectedSkill, setSelectedSkill] = useState<SkillRecord | null>(null);
  const [drawerTab, setDrawerTab] = useState<"preview" | "edit" | "files" | "diff" | "audit">("preview");
  const [installModalSkill, setInstallModalSkill] = useState<SkillRecord | null>(null);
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
      const [filtered, unfiltered] = await Promise.all([
        api.searchSkills({
          q: query,
          source: sourceFilter,
          agent: agentFilter || undefined,
          installedOnly,
          syncStatus: syncFilter
        }),
        api.searchSkills({})
      ]);
      const nextFiltered = filtered.results.map((r) => r.skill);
      const nextAll = unfiltered.results.map((r) => r.skill);
      setSkills(nextFiltered);
      setAllSkills(nextAll);
      setSelectedSkill((prev) => (prev ? nextAll.find((s) => s.id === prev.id) ?? prev : null));
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setLoading(false);
    }
  }, [query, sourceFilter, agentFilter, installedOnly, syncFilter, notify]);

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
        setView("catalog");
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

  const localCount = allSkills.filter((s) => s.sourceType === "local").length;
  const remoteCount = allSkills.filter((s) => s.sourceType !== "local").length;
  const divergedCount = allSkills.filter((s) => s.sourceType === "local" && s.syncStatus === "diverged").length;

  return (
    <div className="min-h-screen bg-[#090b10] text-slate-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-[#090b10]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600/20 text-indigo-400 ring-1 ring-indigo-500/40">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-slate-100">skill-search</h1>
              <p className="text-[11px] text-slate-400">
                Unified Skills Hub for{" "}
                <span className="text-amber-300">Claude</span> •{" "}
                <span className="text-emerald-300">Codex</span> •{" "}
                <span className="text-indigo-300">Antigravity</span>
              </p>
            </div>
          </div>

          <nav className="flex items-center gap-1 rounded-xl border border-slate-800 bg-[#11151e] p-1">
            <button
              onClick={() => setView("catalog")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                view === "catalog" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Search className="h-3.5 w-3.5" />
              Search Catalog
            </button>
            <button
              onClick={() => setView("sync")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                view === "sync" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <ArrowRightLeft className="h-3.5 w-3.5" />
              Sync & Diff Matrix
              {divergedCount > 0 && (
                <span className="rounded-full bg-amber-500/25 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                  {divergedCount}
                </span>
              )}
            </button>
            <button
              onClick={() => setView("sources")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                view === "sources" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Settings2 className="h-3.5 w-3.5" />
              Sources & MCP Setup
            </button>
          </nav>

          <div className="flex items-center gap-2">
            <button
              disabled={refreshing}
              onClick={() => void handleRefresh(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#11151e] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-indigo-500/50 hover:text-indigo-300 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
              {refreshing ? "Refreshing..." : "Sync Catalogs"}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl space-y-5 px-5 py-6">
        {/* Compact Stats Ribbon */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-800/90 bg-[#11151e] px-4 py-3">
            <div className="text-[11px] text-slate-400">Local Installed Skills</div>
            <div className="mt-0.5 text-xl font-bold text-slate-100">{localCount}</div>
          </div>
          <div className="rounded-xl border border-slate-800/90 bg-[#11151e] px-4 py-3">
            <div className="text-[11px] text-slate-400">Indexed Remote Skills</div>
            <div className="mt-0.5 text-xl font-bold text-sky-300">{remoteCount}</div>
          </div>
          <div className="rounded-xl border border-slate-800/90 bg-[#11151e] px-4 py-3">
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <AlertTriangle className="h-3 w-3 text-amber-400" />
              Diverged Across Agents
            </div>
            <div className="mt-0.5 text-xl font-bold text-amber-300">{divergedCount}</div>
          </div>
          <div className="rounded-xl border border-slate-800/90 bg-[#11151e] px-4 py-3">
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <ShieldCheck className="h-3 w-3 text-emerald-400" />
              Pre-Install Trust Audit
            </div>
            <div className="mt-0.5 text-sm font-semibold text-emerald-300">Active Gate</div>
          </div>
        </div>

        {view === "catalog" ? (
          <div className="space-y-4">
            {/* Search & Facet Bar */}
            <div className="space-y-3 rounded-xl border border-slate-800 bg-[#11151e] p-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  ref={searchInputRef}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder='Search skills across Claude, Codex, Antigravity, team Git repos & GitHub... (press "/" to focus)'
                  className="w-full rounded-xl border border-slate-700/90 bg-[#090b10] py-2.5 pl-10 pr-4 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-slate-500">Source:</span>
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
                    className={`rounded-lg px-2.5 py-1 font-medium transition ${
                      sourceFilter === opt.id
                        ? "bg-indigo-600 text-white"
                        : "border border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}

                <span className="ml-2 text-slate-500">Agent:</span>
                <button
                  onClick={() => setAgentFilter("")}
                  className={`rounded-lg px-2.5 py-1 font-medium ${
                    agentFilter === ""
                      ? "bg-slate-700 text-white"
                      : "border border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Any
                </button>
                {ALL_AGENTS.map((a) => (
                  <button
                    key={a}
                    onClick={() => setAgentFilter(agentFilter === a ? "" : a)}
                    className={`rounded-lg border px-2.5 py-1 font-medium transition ${
                      agentFilter === a
                        ? AGENT_META[a].badgeClass
                        : "border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {AGENT_META[a].short}
                  </button>
                ))}

                <label className="ml-auto flex cursor-pointer items-center gap-1.5 text-slate-300">
                  <input
                    type="checkbox"
                    checked={installedOnly}
                    onChange={(e) => setInstalledOnly(e.target.checked)}
                    className="rounded border-slate-600 bg-slate-900"
                  />
                  Installed only
                </label>

                <button
                  onClick={() => setSyncFilter(syncFilter === "diverged" ? "" : "diverged")}
                  className={`rounded-lg border px-2.5 py-1 font-medium ${
                    syncFilter === "diverged"
                      ? "border-amber-500/40 bg-amber-500/20 text-amber-300"
                      : "border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Diverged only
                </button>
              </div>
            </div>

            {loading ? (
              <div className="py-12 text-center text-sm text-slate-400">Searching skills...</div>
            ) : skills.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-800 bg-[#11151e]/60 p-12 text-center">
                <p className="text-sm text-slate-300">No matching skills found.</p>
                <p className="mt-1 text-xs text-slate-500">
                  Click <strong className="text-slate-300">Sync Catalogs</strong> above to fetch configured GitHub &
                  team Git repositories, or clear active filters.
                </p>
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

      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 max-w-md rounded-xl border px-4 py-3 text-xs font-medium shadow-2xl ${
            toast.tone === "error"
              ? "border-rose-500/40 bg-rose-950/95 text-rose-200"
              : "border-emerald-500/40 bg-emerald-950/95 text-emerald-200"
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
