import type { RefObject } from "react";
import {
  AlertTriangle,
  BookOpen,
  Check,
  Download,
  FileCode2,
  Globe,
  Search,
  ShieldCheck,
  X
} from "lucide-react";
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
} from "../types";
import { AgentLogo } from "./AiLogos";

interface OverviewDashboardProps {
  skills: SkillRecord[];
  allSkills: SkillRecord[];
  categoryCounts: Partial<Record<SkillCategory, number>>;
  setupInfo: AgentSetupInfo[];
  loading: boolean;
  query: string;
  sourceFilter: string;
  categoryFilter: SkillCategory | "all";
  agentFilter: AgentId | "";
  installedOnly: boolean;
  syncFilter: SyncStatus | "";
  searchInputRef: RefObject<HTMLInputElement | null>;
  onQueryChange: (q: string) => void;
  onSourceChange: (src: string) => void;
  onCategoryChange: (cat: SkillCategory | "all") => void;
  onAgentChange: (agent: AgentId | "") => void;
  onInstalledOnlyChange: (val: boolean) => void;
  onSyncFilterChange: (val: SyncStatus | "") => void;
  onResetFilters: () => void;
  onSearchGitHub: (q: string) => void;
  onOpenSync: () => void;
  onInspect: (skill: SkillRecord, tab?: "preview" | "edit" | "files" | "diff" | "audit") => void;
  onInstallClick: (skill: SkillRecord) => void;
}

const SOURCE_OPTIONS = [
  { id: "all", label: "All sources" },
  { id: "local", label: "Local" },
  { id: "git", label: "Team Git" },
  { id: "github", label: "GitHub" },
  { id: "registry", label: "Registry" }
];

const SOURCE_LABELS: Record<SkillRecord["sourceType"], string> = {
  local: "Local",
  git: "Team Git",
  github: "GitHub",
  registry: "Registry"
};

export function OverviewDashboard({
  skills,
  allSkills,
  categoryCounts,
  setupInfo,
  loading,
  query,
  sourceFilter,
  categoryFilter,
  agentFilter,
  installedOnly,
  syncFilter,
  searchInputRef,
  onQueryChange,
  onSourceChange,
  onCategoryChange,
  onAgentChange,
  onInstalledOnlyChange,
  onSyncFilterChange,
  onResetFilters,
  onSearchGitHub,
  onOpenSync,
  onInspect,
  onInstallClick
}: OverviewDashboardProps) {
  const localSkills = allSkills.filter((s) => s.sourceType === "local");
  const remoteSkills = allSkills.filter((s) => s.sourceType !== "local");
  const divergedSkills = localSkills.filter((s) => s.syncStatus === "diverged");

  const countForAgent = (agent: AgentId) =>
    localSkills.filter((s) => s.installs.global[agent].installed || s.installs.workspace[agent].installed).length;

  const hasActiveFilters =
    Boolean(query.trim()) ||
    sourceFilter !== "all" ||
    categoryFilter !== "all" ||
    Boolean(agentFilter) ||
    installedOnly ||
    Boolean(syncFilter);

  return (
    <div className="space-y-6">
      {/* Header row + inline 3-agent filter strip (unenclosed) */}
      <div className="flex flex-col justify-between gap-4 border-b border-rule pb-5 lg:flex-row lg:items-end">
        <div className="min-w-0 space-y-1">
          <h1 className="text-2xl font-semibold text-ink sm:text-[28px]">skill-search</h1>
          <p className="text-sm text-muted">
            <span className="font-mono text-ink tabular-nums">{allSkills.length}</span> indexed skills (
            <span className="font-mono text-ink-2 tabular-nums">{localSkills.length}</span> local,{" "}
            <span className="font-mono text-ink-2 tabular-nums">{remoteSkills.length}</span> remote)
            {divergedSkills.length > 0 ? (
              <>
                {", "}
                <button
                  type="button"
                  onClick={onOpenSync}
                  className="font-medium text-warn-ink underline decoration-warn/50 underline-offset-2 hover:text-ink"
                >
                  {divergedSkills.length} diverged across agents
                </button>
              </>
            ) : null}
          </p>
        </div>

        {/* Flat hairline 3-agent summary & quick filter strip */}
        <div
          role="group"
          aria-label="Filter skills by installed AI agent"
          className="grid grid-cols-1 divide-y divide-rule overflow-hidden rounded-md border border-rule bg-paper sm:grid-cols-3 sm:divide-x sm:divide-y-0"
        >
          {ALL_AGENTS.map((agent) => {
            const active = agentFilter === agent;
            const count = countForAgent(agent);
            const info = setupInfo.find((i) => i.agent === agent);
            return (
              <button
                key={agent}
                type="button"
                aria-pressed={active}
                onClick={() => onAgentChange(active ? "" : agent)}
                className={`flex items-center justify-between gap-2.5 px-3 py-2 text-left transition-colors sm:justify-start ${
                  active ? "bg-accent-wash" : "hover:bg-paper-2"
                }`}
                title={`Filter by ${AGENT_META[agent].label} (${AGENT_META[agent].subtitle})`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <AgentLogo agent={agent} className="h-4 w-4 shrink-0" />
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-xs font-medium text-ink">{AGENT_META[agent].short}</span>
                      <span className="hidden font-mono text-xs font-medium text-ink tabular-nums sm:inline">
                        {count}
                      </span>
                    </div>
                    <div className="truncate text-[11px] text-muted">
                      {info?.mcpConfigured ? "MCP active" : "Local scan"}
                    </div>
                  </div>
                </div>
                <span className="font-mono text-xs font-medium text-ink tabular-nums sm:hidden">{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Search bar + category tabs + secondary filter strip */}
      <div className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="text"
              aria-label="Search skills, anti-slop rules, or repositories"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder="Search skills by name, tag, anti-slop rule, or repo… (press /)"
              className="h-10 w-full rounded-md border border-rule-2 bg-key-face pl-9 pr-9 text-sm text-ink placeholder:text-muted transition-colors focus:border-accent"
            />
            {query && (
              <button
                type="button"
                onClick={() => onQueryChange("")}
                aria-label="Clear search query"
                className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-sm text-muted hover:bg-paper-2 hover:text-ink"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => onSearchGitHub(query || (categoryFilter === "anti-slop" ? "anti-slop" : ""))}
            className="btn-primary inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-md px-4 text-xs font-medium whitespace-nowrap"
          >
            <Globe className="h-3.5 w-3.5" aria-hidden="true" />
            {query.trim() ? `Search GitHub for "${query.trim()}"` : "Search all of GitHub"}
          </button>
        </div>

        {/* Category strip */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onCategoryChange("all")}
            className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
              categoryFilter === "all"
                ? "border-accent bg-accent-wash text-accent-deep"
                : "border-rule bg-paper text-ink-2 hover:border-rule-2 hover:text-ink"
            }`}
          >
            <span>All</span>
            <span className="font-mono text-[11px] tabular-nums opacity-75">{allSkills.length}</span>
          </button>
          {ALL_CATEGORIES.map((cat) => {
            const meta = CATEGORY_META[cat];
            const count = categoryCounts[cat] ?? 0;
            const active = categoryFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => onCategoryChange(active ? "all" : cat)}
                className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? "border-accent bg-accent-wash text-accent-deep"
                    : "border-rule bg-paper text-ink-2 hover:border-rule-2 hover:text-ink"
                }`}
              >
                <span>{meta.label}</span>
                <span className="font-mono text-[11px] tabular-nums opacity-70">{count}</span>
              </button>
            );
          })}
        </div>

        {/* Secondary filter controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-rule pt-3 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {SOURCE_OPTIONS.map((opt) => {
              const active = sourceFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSourceChange(opt.id)}
                  className={`h-7 rounded-md px-2.5 font-medium whitespace-nowrap transition-colors ${
                    active
                      ? "bg-paper-3 text-ink"
                      : "text-muted hover:bg-paper-2 hover:text-ink"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="flex cursor-pointer items-center gap-1.5 text-ink-2 hover:text-ink">
              <input
                type="checkbox"
                checked={installedOnly}
                onChange={(e) => onInstalledOnlyChange(e.target.checked)}
                className="rounded-xs border-field accent-accent"
              />
              <span>Installed only</span>
            </label>

            <button
              type="button"
              onClick={() => onSyncFilterChange(syncFilter === "diverged" ? "" : "diverged")}
              className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 font-medium whitespace-nowrap transition-colors ${
                syncFilter === "diverged"
                  ? "border-warn/40 bg-warn-soft text-warn-ink"
                  : "border-rule bg-paper text-ink-2 hover:border-rule-2 hover:text-ink"
              }`}
            >
              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
              <span>Diverged</span>
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="text-xs font-medium text-accent-deep underline decoration-accent/40 underline-offset-2 hover:text-ink"
              >
                Reset filters
              </button>
            )}

            <span className="font-mono text-[11px] text-muted tabular-nums">
              {loading ? "…" : `${skills.length} shown`}
            </span>
          </div>
        </div>
      </div>

      {/* Full-width hairline skill ledger (no outer enclosing card) */}
      {loading ? (
        <div aria-busy="true" aria-label="Loading skills" className="divide-y divide-rule border-y border-rule">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="flex items-center justify-between gap-4 py-3.5">
              <div className="min-w-0 flex-1 space-y-2">
                <div className="h-4 w-44 animate-pulse rounded-xs bg-paper-3" />
                <div className="h-3 w-80 max-w-full animate-pulse rounded-xs bg-paper-2" />
              </div>
              <div className="hidden h-5 w-24 animate-pulse rounded-xs bg-paper-2 md:block" />
              <div className="hidden h-5 w-32 animate-pulse rounded-xs bg-paper-2 lg:block" />
              <div className="flex gap-1.5">
                <div className="h-7 w-16 animate-pulse rounded-md bg-paper-2" />
                <div className="h-7 w-16 animate-pulse rounded-md bg-paper-3" />
              </div>
            </div>
          ))}
        </div>
      ) : skills.length === 0 ? (
        <div className="border-y border-rule py-14 text-center">
          <p className="text-sm font-medium text-ink">
            No skills match{query.trim() ? ` "${query.trim()}"` : " these filters"} in your local catalog.
          </p>
          <p className="mt-1 text-xs text-muted">
            Search all public GitHub skill repositories live, or clear active filters to browse all {allSkills.length}{" "}
            indexed skills.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => onSearchGitHub(query || "agent-skills")}
              className="btn-primary inline-flex h-9 items-center gap-1.5 rounded-md px-4 text-xs font-medium whitespace-nowrap"
            >
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              Search GitHub for "{query.trim() || "agent-skills"}"
            </button>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="btn-secondary inline-flex h-9 items-center rounded-md px-3.5 text-xs font-medium whitespace-nowrap"
              >
                Reset filters
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Mobile stacked hairline ledger (zero horizontal scroll) */}
          <div className="divide-y divide-rule border-y border-rule md:hidden">
            {skills.map((skill) => {
              const catMeta = skill.category ? CATEGORY_META[skill.category] : undefined;
              const isDiverged = skill.syncStatus === "diverged";
              const installedAgents = ALL_AGENTS.filter(
                (a) => skill.installs.global[a].installed || skill.installs.workspace[a].installed
              );

              return (
                <div key={skill.id} className={`space-y-2.5 py-3.5 ${isDiverged ? "bg-warn-soft/35" : ""}`}>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onInspect(skill, "preview")}
                        className="break-words text-left font-[var(--font-display)] text-[15px] font-medium text-ink transition-colors hover:text-accent-deep"
                      >
                        {skill.name}
                      </button>
                      {isDiverged && (
                        <button
                          type="button"
                          onClick={() => onInspect(skill, "diff")}
                          className="inline-flex items-center gap-1 rounded-sm bg-warn-soft px-1.5 py-0.5 text-[11px] font-medium text-warn-ink"
                        >
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                          Diverged
                        </button>
                      )}
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-ink-2">{skill.description}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    {catMeta && (
                      <span className={`inline-flex items-center rounded-sm border px-1.5 py-0.5 font-medium ${catMeta.tagClass}`}>
                        {catMeta.shortLabel}
                      </span>
                    )}
                    <span className="truncate font-mono text-muted">
                      {skill.sourceType === "local" ? "local" : skill.sourceRef}
                    </span>
                    {installedAgents.map((agent) => (
                      <span
                        key={agent}
                        className="inline-flex items-center gap-1 rounded-sm border border-accent/35 bg-accent-wash px-1.5 py-0.5 font-medium text-accent-deep"
                      >
                        <Check className="h-2.5 w-2.5" aria-hidden="true" />
                        {AGENT_META[agent].short}
                      </span>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onInspect(skill, "preview")}
                      className="btn-secondary inline-flex h-8 flex-1 items-center justify-center rounded-md px-2.5 text-xs font-medium"
                    >
                      Inspect
                    </button>
                    <button
                      type="button"
                      onClick={() => onInspect(skill, "audit")}
                      className="btn-secondary inline-flex h-8 w-8 items-center justify-center rounded-md text-ink-2 hover:text-accent-deep"
                      title={`Run trust audit on ${skill.name}`}
                      aria-label={`Audit ${skill.name}`}
                    >
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onInstallClick(skill)}
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-graphite bg-graphite px-3 text-xs font-medium text-graphite-ink transition-colors hover:bg-graphite-2"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Install</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop full-width hairline ledger (fits cleanly with zero horizontal overflow) */}
          <div className="hidden border-y border-rule md:block">
            <table className="w-full table-fixed border-collapse text-left">
              <thead>
                <tr className="border-b border-rule text-xs font-medium text-muted">
                  <th scope="col" className="w-[42%] py-2.5 pr-4 font-[var(--font-display)] font-medium xl:w-[39%]">
                    Skill
                  </th>
                  <th scope="col" className="w-[14%] py-2.5 pr-3 font-[var(--font-display)] font-medium xl:w-[13%]">
                    Category
                  </th>
                  <th scope="col" className="hidden w-[16%] py-2.5 pr-3 font-[var(--font-display)] font-medium xl:table-cell">
                    Source
                  </th>
                  <th scope="col" className="w-[22%] py-2.5 pr-3 font-[var(--font-display)] font-medium xl:w-[17%]">
                    Agents
                  </th>
                  <th scope="col" className="w-[22%] py-2.5 text-right font-[var(--font-display)] font-medium xl:w-[15%]">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule text-sm">
                {skills.map((skill) => {
                  const catMeta = skill.category ? CATEGORY_META[skill.category] : undefined;
                  const isDiverged = skill.syncStatus === "diverged";

                  return (
                    <tr
                      key={skill.id}
                      className={`transition-colors hover:bg-paper-2/75 ${isDiverged ? "bg-warn-soft/35" : ""}`}
                    >
                      {/* Skill Name & Description */}
                      <td className="py-3.5 pr-4 align-top">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onInspect(skill, "preview")}
                            className="break-words text-left font-[var(--font-display)] text-[15px] font-medium text-ink transition-colors hover:text-accent-deep"
                          >
                            {skill.name}
                          </button>
                          {skill.hasScripts && (
                            <span
                              className="inline-flex items-center gap-1 font-mono text-[11px] text-muted"
                              title="Bundles executable scripts"
                            >
                              <FileCode2 className="h-3 w-3 text-ink-2" aria-hidden="true" />
                              scripts
                            </span>
                          )}
                          {skill.hasReferences && (
                            <span
                              className="inline-flex items-center gap-1 font-mono text-[11px] text-muted"
                              title="Includes reference files"
                            >
                              <BookOpen className="h-3 w-3 text-ink-2" aria-hidden="true" />
                              refs
                            </span>
                          )}
                          {isDiverged && (
                            <button
                              type="button"
                              onClick={() => onInspect(skill, "diff")}
                              className="inline-flex items-center gap-1 rounded-sm bg-warn-soft px-1.5 py-0.5 text-[11px] font-medium text-warn-ink hover:underline"
                            >
                              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                              Diverged
                            </button>
                          )}
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-ink-2">{skill.description}</p>
                        <div className="mt-1 truncate font-mono text-[11px] text-muted xl:hidden">
                          {SOURCE_LABELS[skill.sourceType]}:{" "}
                          {skill.sourceType === "local" ? "local" : skill.sourceRef}
                        </div>
                      </td>

                      {/* Category */}
                      <td className="py-3.5 pr-3 align-top">
                        {catMeta ? (
                          <button
                            type="button"
                            onClick={() => onCategoryChange(skill.category)}
                            className={`inline-flex max-w-full truncate rounded-sm border px-2 py-0.5 text-[11px] font-medium transition-colors hover:border-rule-2 ${catMeta.tagClass}`}
                          >
                            {catMeta.shortLabel}
                          </button>
                        ) : null}
                      </td>

                      {/* Source (xl+) */}
                      <td className="hidden py-3.5 pr-3 align-top xl:table-cell">
                        <div className="text-xs font-medium text-ink-2">{SOURCE_LABELS[skill.sourceType]}</div>
                        <div
                          className="truncate font-mono text-[11px] text-muted"
                          title={skill.sourceType === "local" ? "Installed locally" : skill.sourceRef}
                        >
                          {skill.sourceType === "local" ? "local" : skill.sourceRef}
                        </div>
                      </td>

                      {/* Agents status */}
                      <td className="py-3.5 pr-3 align-top">
                        <div className="flex flex-wrap items-center gap-1">
                          {ALL_AGENTS.map((agent) => {
                            const installed =
                              skill.installs.global[agent].installed || skill.installs.workspace[agent].installed;
                            return (
                              <span
                                key={agent}
                                title={
                                  installed
                                    ? `Installed in ${AGENT_META[agent].label}`
                                    : `Not installed in ${AGENT_META[agent].label}`
                                }
                                className={`inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[11px] font-medium ${
                                  installed
                                    ? "border-accent/35 bg-accent-wash text-accent-deep"
                                    : "border-rule bg-paper text-muted"
                                }`}
                              >
                                {installed ? <Check className="h-2.5 w-2.5" aria-hidden="true" /> : null}
                                {agent === "antigravity" ? "Agy" : AGENT_META[agent].short}
                              </span>
                            );
                          })}
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 text-right align-top">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onInspect(skill, "preview")}
                            className="btn-secondary inline-flex h-8 items-center rounded-md px-2.5 text-xs font-medium whitespace-nowrap"
                          >
                            Inspect
                          </button>
                          <button
                            type="button"
                            onClick={() => onInspect(skill, "audit")}
                            className="btn-secondary inline-flex h-8 w-8 items-center justify-center rounded-md text-ink-2 hover:text-accent-deep"
                            title={`Run trust audit on ${skill.name}`}
                            aria-label={`Audit ${skill.name}`}
                          >
                            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onInstallClick(skill)}
                            className="inline-flex h-8 items-center gap-1 rounded-md border border-graphite bg-graphite px-2.5 text-xs font-medium whitespace-nowrap text-graphite-ink transition-colors hover:bg-graphite-2"
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Install</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
