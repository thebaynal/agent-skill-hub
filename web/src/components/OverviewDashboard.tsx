import { useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  FileCode2,
  FolderGit2,
  Globe,
  Loader2,
  ShieldCheck
} from "lucide-react";
import { AGENT_META, ALL_AGENTS, type AgentId, type AgentSetupInfo, type SkillRecord } from "../types";
import { AgentLogo, AntigravityLogo, ClaudeLogo, CodexLogo } from "./AiLogos";

interface OverviewDashboardProps {
  skills: SkillRecord[];
  setupInfo: AgentSetupInfo[];
  refreshing: boolean;
  onRefresh: () => void;
  onInspect: (skill: SkillRecord, tab?: "preview" | "edit" | "files" | "diff" | "audit") => void;
  onOpenCatalog: (filter?: { source?: string; agent?: AgentId }) => void;
  onOpenSync: () => void;
  onOpenSources: () => void;
}

export function OverviewDashboard({
  skills,
  setupInfo,
  refreshing,
  onRefresh,
  onInspect,
  onOpenCatalog,
  onOpenSync,
  onOpenSources
}: OverviewDashboardProps) {
  const [focusedIndex, setFocusedIndex] = useState<number>(1);
  const agentOrder: AgentId[] = ["antigravity", "claude", "codex"];
  const focusedAgent = agentOrder[focusedIndex];

  const localSkills = skills.filter((s) => s.sourceType === "local");
  const remoteSkills = skills.filter((s) => s.sourceType !== "local");
  const gitSkills = skills.filter((s) => s.sourceType === "git");
  const githubSkills = skills.filter((s) => s.sourceType === "github");
  const divergedSkills = localSkills.filter((s) => s.syncStatus === "diverged");
  const syncedSkills = localSkills.filter((s) => s.syncStatus === "synced");

  const countForAgent = (agent: AgentId) =>
    localSkills.filter((s) => s.installs.global[agent].installed || s.installs.workspace[agent].installed).length;

  const claudeCount = countForAgent("claude");
  const codexCount = countForAgent("codex");
  const agyCount = countForAgent("antigravity");
  const configuredMcpCount = setupInfo.filter((a) => a.mcpConfigured).length;

  const chartBars: Array<{
    key: string;
    label: string;
    value: number;
    tone: "periwinkle" | "amber" | "neutral";
    onClick: () => void;
  }> = [
    { key: "claude", label: "Claude", value: claudeCount, tone: "amber", onClick: () => onOpenCatalog({ agent: "claude" }) },
    { key: "codex", label: "Codex", value: codexCount, tone: "neutral", onClick: () => onOpenCatalog({ agent: "codex" }) },
    {
      key: "antigravity",
      label: "Antigravity",
      value: agyCount,
      tone: "periwinkle",
      onClick: () => onOpenCatalog({ agent: "antigravity" })
    },
    { key: "git", label: "Team Git", value: gitSkills.length, tone: "neutral", onClick: () => onOpenCatalog({ source: "git" }) },
    { key: "github", label: "GitHub", value: githubSkills.length, tone: "amber", onClick: () => onOpenCatalog({ source: "github" }) }
  ];

  const maxBarValue = Math.max(1, ...chartBars.map((b) => b.value));
  const recentSkills = skills.slice(0, 3);

  const focusedInfo = setupInfo.find((i) => i.agent === focusedAgent);
  const focusedCount = countForAgent(focusedAgent);

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* LEFT HERO COLUMN */}
      <div className="flex flex-col justify-between gap-4 lg:col-span-5">
        <div className="relative flex min-h-[340px] flex-col items-center justify-between overflow-hidden rounded-[22px] px-3 py-3">
          {/* Live status action pill */}
          <button
            type="button"
            role="status"
            onClick={onRefresh}
            disabled={refreshing}
            className="ceramic-pill z-10 inline-flex items-center gap-2 rounded-xl px-4 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-surface"
            title="Re-scan local and remote catalogs"
          >
            {refreshing ? <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" aria-hidden="true" /> : null}
            <span>{refreshing ? "Scanning catalogs…" : "Catalog active"}</span>
          </button>

          {/* 3-Logo Vertical Precision Stack + Stepper Pill */}
          <div className="relative my-2 flex w-full items-center justify-center gap-3 py-1">
            <div className="relative flex w-full max-w-[310px] flex-col items-center gap-3">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-4 left-1/2 w-[2px] -translate-x-1/2 bg-rule"
              />

              {agentOrder.map((agent, idx) => {
                const isFocused = idx === focusedIndex;
                const count = countForAgent(agent);
                const info = setupInfo.find((i) => i.agent === agent);
                const focusRing =
                  agent === "claude"
                    ? "ring-2 ring-amber/60"
                    : agent === "antigravity"
                      ? "ring-2 ring-accent/60"
                      : "ring-2 ring-ink/35";

                return (
                  <button
                    key={agent}
                    type="button"
                    aria-pressed={isFocused}
                    onClick={() => setFocusedIndex(idx)}
                    onDoubleClick={() => onOpenCatalog({ agent })}
                    className={`ceramic-medallion relative z-10 flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left transition-opacity duration-150 ${
                      isFocused ? focusRing : "opacity-85 hover:opacity-100"
                    }`}
                  >
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                        agent === "claude"
                          ? "bg-amber-soft"
                          : agent === "antigravity"
                            ? "bg-accent-soft"
                            : "bg-surface-well"
                      }`}
                    >
                      <AgentLogo agent={agent} className="h-6 w-6" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-ink">{AGENT_META[agent].label}</span>
                        <span className="text-xs font-bold text-ink tabular-nums">{count}</span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-muted">
                        <span className="truncate font-mono">{AGENT_META[agent].subtitle}</span>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            info?.mcpConfigured ? "bg-accent-soft text-accent-ink" : "bg-surface-well text-muted"
                          }`}
                        >
                          {info?.mcpConfigured ? "MCP live" : "Ready"}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="ceramic-pill z-20 flex shrink-0 flex-col items-center rounded-full p-1">
              <button
                type="button"
                onClick={() => setFocusedIndex((i) => (i + agentOrder.length - 1) % agentOrder.length)}
                className="rounded-full p-1.5 text-muted transition-colors hover:bg-surface-well hover:text-ink"
                aria-label="Focus previous AI agent"
              >
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setFocusedIndex((i) => (i + 1) % agentOrder.length)}
                className="rounded-full p-1.5 text-muted transition-colors hover:bg-surface-well hover:text-ink"
                aria-label="Focus next AI agent"
              >
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Bottom Callout Row */}
          <div className="z-10 flex w-full items-end justify-between gap-3">
            <button
              type="button"
              onClick={() => onOpenCatalog({ agent: focusedAgent })}
              className="ceramic-pill rounded-2xl px-4 py-3 text-left transition-colors hover:bg-surface"
            >
              <div className="text-[11px] font-medium text-muted">{AGENT_META[focusedAgent].short} skills</div>
              <div className="mt-0.5 flex items-baseline gap-1.5">
                <span className="text-xl font-bold tracking-tight text-ink tabular-nums">{focusedCount}</span>
                <span className="text-xs text-muted">/ {skills.length} total</span>
              </div>
            </button>

            <div className="px-2 py-1 text-right">
              <div className="text-[11px] font-medium text-muted">
                {focusedInfo?.mcpConfigured ? "MCP bridge" : "Trust audit gate"}
              </div>
              <div className="mt-0.5 text-lg font-bold tracking-tight text-ink tabular-nums">
                {divergedSkills.length === 0 ? "100% clean" : `${divergedSkills.length} diverged`}
              </div>
            </div>
          </div>
        </div>

        {/* BOTTOM-LEFT CARD: Agent Sync Matrix */}
        <div
          onClick={onOpenSync}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onOpenSync();
            }
          }}
          className="ceramic-card group cursor-pointer rounded-[22px] p-5 transition-colors hover:bg-surface-raised"
        >
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-ink">Agent sync matrix</h3>
            <span className="text-xs font-semibold text-accent-ink group-hover:text-ink">Open matrix</span>
          </div>

          <div className="relative mb-4">
            <div className="grid grid-cols-8 text-center text-[11px] font-medium text-muted">
              {["C-G", "C-W", "X-G", "X-W", "A-G", "A-W", "Git", "GH"].map((col) => (
                <div key={col} className="pb-2">
                  {col}
                </div>
              ))}
            </div>

            <div className="relative h-20">
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid grid-cols-8">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="border-r border-rule/60 last:border-r-0" />
                ))}
              </div>

              <div className="absolute left-[18%] right-[12%] top-3 flex items-center">
                <div className="h-[1px] flex-1 bg-rule" />
                <span className="rounded-full bg-surface-well px-3 py-1 text-[11px] font-medium text-ink">
                  Synced skills ({syncedSkills.length})
                </span>
                <div className="h-[1px] flex-1 bg-rule" />
              </div>

              <div className="absolute bottom-2 left-[8%] right-[26%] flex items-center">
                <div className="h-[1px] flex-1 bg-rule" />
                <span className="rounded-full bg-surface-well px-3 py-1 text-[11px] font-medium text-ink">
                  {divergedSkills.length > 0
                    ? `${divergedSkills.length} diverged`
                    : `${remoteSkills.length} remote indexed`}
                </span>
                <div className="h-[1px] flex-1 bg-rule" />
              </div>
            </div>
          </div>

          <div
            aria-hidden="true"
            className="flex h-3 w-full items-center gap-1 overflow-hidden rounded-full bg-surface-well p-0.5"
          >
            <div className="flex h-full w-[28%] gap-[2px]">
              {Array.from({ length: 9 }).map((_, idx) => (
                <span key={idx} className="h-full flex-1 rounded-xs bg-surface-raised" />
              ))}
            </div>
            <div
              className="h-full rounded-full bg-amber"
              style={{
                width: `${Math.max(18, Math.min(36, Math.round((localSkills.length / Math.max(1, skills.length)) * 72)))}%`
              }}
            />
            <div className="h-full flex-1 rounded-full bg-accent" />
          </div>
        </div>
      </div>

      {/* RIGHT BENTO COLUMN */}
      <div className="flex flex-col gap-5 lg:col-span-7">
        {/* TOP-RIGHT LARGE CARD: Skill Coverage by Source */}
        <div className="ceramic-card rounded-[22px] p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-lg font-bold tracking-tight text-ink">Skill coverage by source</h2>
              <p className="mt-0.5 text-xs text-muted">
                Distribution across local agents, private Git repos, and GitHub
              </p>
            </div>
            <div
              role="status"
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                divergedSkills.length > 0 ? "bg-amber-soft text-amber-ink" : "bg-accent-soft text-accent-ink"
              }`}
            >
              {divergedSkills.length > 0 ? `${divergedSkills.length} diverged` : "System nominal"}
            </div>
          </div>

          <div className="mt-4 grid items-end gap-5 sm:grid-cols-[150px_minmax(0,1fr)]">
            <div className="flex flex-col justify-between gap-3.5 pb-1">
              <div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-4xl font-bold tracking-tight text-ink tabular-nums">{skills.length}</span>
                  <span className="text-sm font-semibold text-ink-2">skills</span>
                </div>
                <div className="mt-1 text-xs text-muted">
                  {localSkills.length} local, {remoteSkills.length} remote
                </div>
              </div>

              <button
                type="button"
                onClick={() => onOpenCatalog()}
                className="ceramic-pill inline-flex w-fit items-center rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap text-ink transition-colors hover:bg-surface"
              >
                Explore catalog
              </button>
            </div>

            <div className="grid h-44 grid-cols-5 items-end gap-2.5 pt-5">
              {chartBars.map((bar) => {
                const heightPct = Math.max(16, Math.round((bar.value / maxBarValue) * 100));
                const barCls =
                  bar.tone === "amber" ? "bar-amber" : bar.tone === "periwinkle" ? "bar-periwinkle" : "bar-neutral";

                return (
                  <button
                    key={bar.key}
                    type="button"
                    onClick={bar.onClick}
                    className="group flex h-full flex-col items-center justify-end gap-2"
                    title={`Filter catalog by ${bar.label} (${bar.value} skills)`}
                  >
                    <span className="text-xs font-semibold text-ink tabular-nums">{bar.value}</span>
                    <div
                      className={`w-full rounded-t-md transition-opacity duration-150 group-hover:opacity-80 ${barCls}`}
                      style={{ height: `${heightPct}%` }}
                    />
                    <span className="text-[11px] font-medium text-muted group-hover:text-ink">{bar.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* BOTTOM-RIGHT 2-CARD ROW */}
        <div className="grid flex-1 gap-5 sm:grid-cols-2">
          {/* Skill & Audit Log */}
          <div className="ceramic-card flex flex-col justify-between rounded-[22px] p-5">
            <div>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-ink">Skill and audit log</h3>
                <span className="rounded-full bg-surface-well px-2.5 py-0.5 text-[11px] font-semibold text-ink tabular-nums">
                  {skills.length} total
                </span>
              </div>

              <div className="divide-y divide-rule/70">
                {recentSkills.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted">No skills indexed yet.</p>
                ) : (
                  recentSkills.map((skill) => {
                    const installed = skill.syncStatus !== "uninstalled";
                    const agentNames = ALL_AGENTS.filter(
                      (a) => skill.installs.global[a].installed || skill.installs.workspace[a].installed
                    )
                      .map((a) => AGENT_META[a].short)
                      .join(", ");

                    return (
                      <button
                        key={skill.id}
                        type="button"
                        onClick={() => onInspect(skill, "preview")}
                        className="flex w-full items-center justify-between gap-3 px-1.5 py-2.5 text-left transition-colors hover:bg-surface-well/60"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-code-bg text-code-ink">
                            {skill.sourceType === "local" ? (
                              skill.installs.global.antigravity.installed ? (
                                <AntigravityLogo className="h-5 w-5" />
                              ) : skill.installs.global.claude.installed ? (
                                <ClaudeLogo className="h-5 w-5" />
                              ) : (
                                <FileCode2 className="h-4 w-4 text-code-ink" aria-hidden="true" />
                              )
                            ) : skill.sourceType === "git" ? (
                              <FolderGit2 className="h-4 w-4 text-code-hunk-ink" aria-hidden="true" />
                            ) : (
                              <Globe className="h-4 w-4 text-amber" aria-hidden="true" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-ink">{skill.name}</div>
                            <div className="truncate text-[11px] text-muted">
                              {skill.sourceType === "local"
                                ? `Installed in ${agentNames}`
                                : `${skill.sourceType}: ${skill.sourceRef}`}
                            </div>
                          </div>
                        </div>

                        {installed ? (
                          <span
                            aria-label="Installed"
                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                        ) : (
                          <span
                            aria-label="Remote skill"
                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-well text-muted"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* MCP Bridge Port */}
          <div className="ceramic-card flex flex-col justify-between rounded-[22px] p-5">
            <div>
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-ink">MCP bridge port</h3>
                <span className="rounded-full bg-surface-well px-2.5 py-0.5 text-[11px] font-semibold text-ink tabular-nums">
                  10 tools
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="text-[11px] text-muted">Agents wired</div>
                  <div className="mt-0.5 text-lg font-bold text-ink tabular-nums">{configuredMcpCount} / 3</div>
                </div>
                <div>
                  <div className="text-[11px] text-muted">Audit guard</div>
                  <div className="mt-0.5 text-lg font-bold text-ink">Strict</div>
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-col items-center justify-end">
              <div className="flex items-center justify-center gap-3 rounded-2xl bg-surface-well px-5 py-3.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-raised">
                  <ClaudeLogo className="h-6 w-6" />
                </div>
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-surface-raised">
                  <AntigravityLogo className="h-7 w-7" />
                </div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-raised">
                  <CodexLogo className="h-6 w-6" />
                </div>
              </div>

              <button
                type="button"
                onClick={onOpenSources}
                className="mt-3 text-xs font-semibold text-accent-ink transition-colors hover:text-ink"
              >
                Configure MCP and sources
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
