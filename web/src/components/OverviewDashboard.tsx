import { useState } from "react";
import {
  ArrowUpRight,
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
  const [focusedIndex, setFocusedIndex] = useState<number>(1); // Default focus: Claude (center amber medallion)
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

  // Signature 5-bar architectural chart (matches reference "Extraction rate by hour")
  const chartBars: Array<{
    key: string;
    label: string;
    value: number;
    tone: "periwinkle" | "amber" | "neutral";
    onClick: () => void;
  }> = [
    {
      key: "claude",
      label: "Claude",
      value: claudeCount,
      tone: "amber",
      onClick: () => onOpenCatalog({ agent: "claude" })
    },
    {
      key: "codex",
      label: "Codex",
      value: codexCount,
      tone: "neutral",
      onClick: () => onOpenCatalog({ agent: "codex" })
    },
    {
      key: "antigravity",
      label: "Antigravity",
      value: agyCount,
      tone: "periwinkle",
      onClick: () => onOpenCatalog({ agent: "antigravity" })
    },
    {
      key: "git",
      label: "Team Git",
      value: gitSkills.length,
      tone: "neutral",
      onClick: () => onOpenCatalog({ source: "git" })
    },
    {
      key: "github",
      label: "GitHub",
      value: githubSkills.length,
      tone: "amber",
      onClick: () => onOpenCatalog({ source: "github" })
    }
  ];

  const maxBarValue = Math.max(1, ...chartBars.map((b) => b.value));
  const recentSkills = skills.slice(0, 3);

  const focusedInfo = setupInfo.find((i) => i.agent === focusedAgent);
  const focusedCount = countForAgent(focusedAgent);

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* LEFT HERO COLUMN (Replaces 3D Tower with Interactive AI Logos Core + Port Matrix) */}
      <div className="flex flex-col justify-between gap-4 lg:col-span-5">
        {/* AI Logos Vertical Core Stage */}
        <div className="relative flex min-h-[340px] flex-col items-center justify-between overflow-hidden rounded-[22px] px-3 py-3">
          {/* Top floating status pill ("Scanning") */}
          <button
            onClick={onRefresh}
            disabled={refreshing}
            className="ceramic-pill z-10 inline-flex items-center gap-2 rounded-xl px-4 py-1.5 text-xs font-medium text-[#14161a] transition hover:bg-white"
            title="Click to re-scan local & remote catalogs"
          >
            <span>{refreshing ? "Scanning" : "Catalog active"}</span>
            {refreshing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#6e7bf2]" />
            ) : (
              <span className="h-2 w-2 rounded-full bg-[#6e7bf2] shadow-[0_0_8px_#6e7bf2]" />
            )}
          </button>

          {/* Sculpted 3-Logo Vertical Precision Stack + non-overlapping Stepper Pill */}
          <div className="relative my-2 flex w-full items-center justify-center gap-3 py-1">
            <div className="relative flex w-full max-w-[310px] flex-col items-center gap-3">
              {/* Subtle vertical spine & ambient studio glow */}
              <div className="pointer-events-none absolute inset-y-4 left-1/2 w-[2px] -translate-x-1/2 bg-gradient-to-b from-[#6e7bf2]/45 via-[#f59e0b]/55 to-[#14161a]/25" />
              <div className="pointer-events-none absolute left-1/2 top-1/2 h-40 w-40 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#f59e0b]/15 blur-3xl" />

              {agentOrder.map((agent, idx) => {
                const isFocused = idx === focusedIndex;
                const count = countForAgent(agent);
                const info = setupInfo.find((i) => i.agent === agent);
                const glowBorder =
                  agent === "claude"
                    ? "ring-2 ring-[#f59e0b]/55 shadow-[0_16px_36px_rgba(245,158,11,0.18)]"
                    : agent === "antigravity"
                      ? "ring-2 ring-[#6e7bf2]/55 shadow-[0_16px_36px_rgba(110,123,242,0.18)]"
                      : "ring-2 ring-[#14161a]/30 shadow-[0_16px_36px_rgba(20,22,26,0.12)]";

                return (
                  <button
                    key={agent}
                    onClick={() => setFocusedIndex(idx)}
                    onDoubleClick={() => onOpenCatalog({ agent })}
                    className={`ceramic-medallion group relative z-10 flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left transition-all duration-200 ${
                      isFocused ? `scale-[1.02] ${glowBorder}` : "opacity-85 hover:scale-[1.01] hover:opacity-100"
                    }`}
                  >
                    {/* Orbital sensor pin (echoing reference tower's glass dots) */}
                    <span
                      className={`absolute -left-1.5 top-1/2 h-3 w-3 -translate-y-1/2 rounded-full border-2 border-white shadow-sm ${
                        isFocused
                          ? agent === "claude"
                            ? "bg-[#f59e0b]"
                            : agent === "antigravity"
                              ? "bg-[#6e7bf2]"
                              : "bg-[#14161a]"
                          : "bg-[#cfd3dc]"
                      }`}
                    />

                    {/* Hardware Logo Tile */}
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${
                        agent === "claude"
                          ? "border-[#f59e0b]/25 bg-gradient-to-br from-[#fff8ed] to-[#fde8c8]"
                          : agent === "antigravity"
                            ? "border-[#6e7bf2]/25 bg-gradient-to-br from-[#f3f4ff] to-[#dfe3ff]"
                            : "border-black/10 bg-gradient-to-br from-white to-[#eceef2]"
                      }`}
                    >
                      <AgentLogo agent={agent} className="h-6 w-6" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[#14161a]">{AGENT_META[agent].label}</span>
                        <span className="font-mono text-xs font-bold text-[#14161a] tabular-nums">
                          {count}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-[#6b7280]">
                        <span className="truncate font-mono">{AGENT_META[agent].subtitle}</span>
                        <span
                          className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                            info?.mcpConfigured
                              ? "bg-[#6e7bf2]/15 text-[#4956d4]"
                              : "bg-black/5 text-[#6b7280]"
                          }`}
                        >
                          {info?.mcpConfigured ? "MCP Live" : "Ready"}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Dedicated side stepper pill (never overlaps medallions) */}
            <div className="ceramic-pill z-20 flex shrink-0 flex-col items-center rounded-full p-1">
              <button
                onClick={() => setFocusedIndex((i) => (i + agentOrder.length - 1) % agentOrder.length)}
                className="rounded-full p-1 text-[#6b7280] hover:bg-black/5 hover:text-[#14161a]"
                aria-label="Focus previous AI agent"
              >
                <ChevronUp className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => setFocusedIndex((i) => (i + 1) % agentOrder.length)}
                className="rounded-full p-1 text-[#6b7280] hover:bg-black/5 hover:text-[#14161a]"
                aria-label="Focus next AI agent"
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Bottom Callout Row (Matches "Bore level 1,240m" + "Peak temp 60.32 °C") */}
          <div className="z-10 flex w-full items-end justify-between gap-3">
            <button
              onClick={() => onOpenCatalog({ agent: focusedAgent })}
              className="ceramic-pill rounded-2xl px-4 py-3 text-left transition hover:bg-white"
            >
              <div className="text-[11px] font-medium text-[#6b7280]">
                {AGENT_META[focusedAgent].short} skills
              </div>
              <div className="mt-0.5 flex items-baseline gap-1.5">
                <span className="text-xl font-bold tracking-tight text-[#14161a] tabular-nums">
                  {focusedCount}
                </span>
                <span className="text-xs text-[#6b7280]">/ {skills.length} total</span>
              </div>
            </button>

            <div className="px-2 py-1 text-right">
              <div className="text-[11px] font-medium text-[#6b7280]">
                {focusedInfo?.mcpConfigured ? "MCP Bridge" : "Trust Audit Gate"}
              </div>
              <div className="mt-0.5 text-lg font-bold tracking-tight text-[#14161a] tabular-nums">
                {divergedSkills.length === 0 ? "100% Clean" : `${divergedSkills.length} Diverged`}
              </div>
            </div>
          </div>
        </div>

        {/* BOTTOM-LEFT CARD: Agent Sync Matrix (Matches "Port matrix") */}
        <div
          onClick={onOpenSync}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === "Enter" && onOpenSync()}
          className="ceramic-card group cursor-pointer rounded-[22px] p-5 transition hover:border-white"
        >
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#14161a]">Agent sync matrix</h3>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#6b7280] group-hover:text-[#14161a]">
              Open matrix <ArrowUpRight className="h-3.5 w-3.5" />
            </span>
          </div>

          {/* Column guide grid matching reference B1..R3 */}
          <div className="relative mb-4">
            <div className="grid grid-cols-8 text-center font-mono text-[10px] font-medium text-[#8b92a1]">
              {["C-G", "C-W", "X-G", "X-W", "A-G", "A-W", "GIT", "GH"].map((col) => (
                <div key={col} className="pb-2">
                  {col}
                </div>
              ))}
            </div>

            <div className="relative h-20">
              <div className="pointer-events-none absolute inset-0 grid grid-cols-8">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="border-r border-black/[0.05] last:border-r-0" />
                ))}
              </div>

              {/* Top horizontal connector seam */}
              <div className="absolute left-[18%] right-[12%] top-3 flex items-center">
                <span className="h-1.5 w-1.5 rounded-full bg-[#14161a]" />
                <div className="h-[1px] flex-1 bg-[#14161a]/30" />
                <span className="ceramic-pill rounded-full px-3 py-1 text-[11px] font-medium text-[#14161a]">
                  Synced skills ({syncedSkills.length})
                </span>
                <div className="h-[1px] flex-1 bg-[#14161a]/30" />
                <span className="h-1.5 w-1.5 rounded-full bg-[#14161a]" />
              </div>

              {/* Bottom horizontal connector seam */}
              <div className="absolute bottom-2 left-[8%] right-[26%] flex items-center">
                <span className="h-1.5 w-1.5 rounded-full bg-[#14161a]" />
                <div className="h-[1px] flex-1 bg-[#14161a]/30" />
                <span className="ceramic-pill rounded-full px-3 py-1 text-[11px] font-medium text-[#14161a]">
                  {divergedSkills.length > 0
                    ? `${divergedSkills.length} diverged`
                    : `${remoteSkills.length} remote indexed`}
                </span>
                <div className="h-[1px] flex-1 bg-[#14161a]/30" />
                <span className="h-1.5 w-1.5 rounded-full bg-[#14161a]" />
              </div>
            </div>
          </div>

          {/* Signature segmented bottom telemetry bar (white ticks + amber + periwinkle) */}
          <div className="flex h-3 w-full items-center gap-1 overflow-hidden rounded-full bg-black/[0.04] p-0.5">
            <div className="flex h-full w-[28%] gap-[2px]">
              {Array.from({ length: 9 }).map((_, idx) => (
                <span key={idx} className="h-full flex-1 rounded-xs bg-white/95" />
              ))}
            </div>
            <div
              className="h-full rounded-full bg-[#f59e0b]"
              style={{ width: `${Math.max(18, Math.min(36, Math.round((localSkills.length / Math.max(1, skills.length)) * 72)))}%` }}
            />
            <div className="h-full flex-1 rounded-full bg-[#6e7bf2]" />
          </div>
        </div>
      </div>

      {/* RIGHT BENTO COLUMN */}
      <div className="flex flex-col gap-5 lg:col-span-7">
        {/* TOP-RIGHT LARGE CARD: Skill Coverage by Source (Matches "Extraction rate by hour") */}
        <div className="ceramic-card rounded-[22px] p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-lg font-bold tracking-tight text-[#14161a]">Skill coverage by source</h2>
              <p className="mt-0.5 text-xs text-[#6b7280]">
                Distribution across local agents, private Git repos, and GitHub
              </p>
            </div>
            <div className="ceramic-pill inline-flex shrink-0 items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-medium text-[#14161a]">
              <span
                className={`h-2.5 w-2.5 rounded-[4px] ${
                  divergedSkills.length > 0 ? "bg-[#f59e0b]" : "bg-[#6e7bf2]"
                }`}
              />
              {divergedSkills.length > 0 ? `${divergedSkills.length} diverged` : "System nominal"}
            </div>
          </div>

          <div className="mt-4 grid items-end gap-5 sm:grid-cols-[145px_1fr]">
            {/* Left Metric + Action Pill */}
            <div className="flex flex-col justify-between gap-3.5 pb-1">
              <div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-4xl font-bold tracking-tight text-[#14161a] tabular-nums">
                    {skills.length}
                  </span>
                  <span className="text-sm font-semibold text-[#4b5563]">skills</span>
                </div>
                <div className="mt-1 text-xs text-[#6b7280]">
                  {localSkills.length} local • {remoteSkills.length} remote
                </div>
              </div>

              <button
                onClick={() => onOpenCatalog()}
                className="ceramic-pill inline-flex w-fit items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-[#14161a] transition hover:bg-white"
              >
                Explore catalog
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* 5 Architectural Gradient Bars */}
            <div className="grid h-44 grid-cols-5 items-end gap-2.5 pt-5">
              {chartBars.map((bar) => {
                const heightPct = Math.max(16, Math.round((bar.value / maxBarValue) * 100));
                const barCls =
                  bar.tone === "amber"
                    ? "bar-amber"
                    : bar.tone === "periwinkle"
                      ? "bar-periwinkle"
                      : "bar-neutral";

                return (
                  <button
                    key={bar.key}
                    onClick={bar.onClick}
                    className="group flex h-full flex-col items-center justify-end gap-2"
                    title={`Filter catalog by ${bar.label} (${bar.value} skills)`}
                  >
                    <span className="text-xs font-semibold text-[#14161a] tabular-nums transition group-hover:scale-105">
                      {bar.value}
                    </span>
                    <div
                      className={`w-full rounded-t-md transition-all duration-300 group-hover:brightness-95 ${barCls}`}
                      style={{ height: `${heightPct}%` }}
                    />
                    <span className="text-[11px] font-medium text-[#7c828f] group-hover:text-[#14161a]">
                      {bar.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* BOTTOM-RIGHT 2-CARD ROW */}
        <div className="grid flex-1 gap-5 sm:grid-cols-2">
          {/* Identification Log -> Skill & Audit Log */}
          <div className="ceramic-card flex flex-col justify-between rounded-[22px] p-5">
            <div>
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#14161a]">Skill & audit log</h3>
                <span className="ceramic-pill rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-[#14161a] tabular-nums">
                  {skills.length} total
                </span>
              </div>

              <div className="space-y-2.5">
                {recentSkills.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#6b7280]">No skills indexed yet.</p>
                ) : (
                  recentSkills.map((skill) => {
                    const installed = skill.syncStatus !== "uninstalled";
                    return (
                      <button
                        key={skill.id}
                        onClick={() => onInspect(skill, "preview")}
                        className="flex w-full items-center justify-between gap-3 rounded-xl px-2 py-2 text-left transition hover:bg-white/75"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-black/5 bg-[#1b1e26] text-white shadow-xs">
                            {skill.sourceType === "local" ? (
                              skill.installs.global.antigravity.installed ? (
                                <AntigravityLogo className="h-5 w-5" />
                              ) : skill.installs.global.claude.installed ? (
                                <ClaudeLogo className="h-5 w-5" />
                              ) : (
                                <FileCode2 className="h-4 w-4 text-slate-200" />
                              )
                            ) : skill.sourceType === "git" ? (
                              <FolderGit2 className="h-4 w-4 text-[#a5b4fc]" />
                            ) : (
                              <Globe className="h-4 w-4 text-[#f59e0b]" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-[#14161a]">{skill.name}</div>
                            <div className="truncate text-[11px] text-[#6b7280]">
                              {skill.sourceType === "local"
                                ? `Installed — ${ALL_AGENTS.filter(
                                    (a) => skill.installs.global[a].installed || skill.installs.workspace[a].installed
                                  )
                                    .map((a) => AGENT_META[a].short)
                                    .join(", ")}`
                                : `${skill.sourceType.toUpperCase()} — ${skill.sourceRef}`}
                            </div>
                          </div>
                        </div>

                        {installed ? (
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#6e7bf2] text-white shadow-xs">
                            <Check className="h-3.5 w-3.5" />
                          </span>
                        ) : (
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-black/[0.06] text-[#6b7280]">
                            <ShieldCheck className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Module Port -> MCP Bridge Port */}
          <div className="ceramic-card flex flex-col justify-between rounded-[22px] p-5">
            <div>
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#14161a]">MCP bridge port</h3>
                <span className="ceramic-pill rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-[#14161a]">
                  9 tools
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="text-[11px] text-[#6b7280]">Agents wired</div>
                  <div className="mt-0.5 text-lg font-bold text-[#14161a] tabular-nums">
                    {configuredMcpCount} / 3
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#6b7280]">Audit guard</div>
                  <div className="mt-0.5 text-lg font-bold text-[#14161a]">Strict</div>
                </div>
              </div>
            </div>

            {/* Compact 3-Logo Hub Ring visual echoing reference bottom-right hardware unit */}
            <div className="mt-5 flex flex-col items-center justify-end">
              <div className="relative flex items-center justify-center gap-3 rounded-2xl border border-white/90 bg-gradient-to-b from-white/90 to-[#e7e9ef] px-5 py-4 shadow-inner">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white shadow-sm ring-1 ring-[#f59e0b]/30">
                  <ClaudeLogo className="h-6 w-6" />
                </div>
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white shadow-md ring-1 ring-[#6e7bf2]/35">
                  <AntigravityLogo className="h-7 w-7" />
                </div>
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white shadow-sm ring-1 ring-black/10">
                  <CodexLogo className="h-6 w-6" />
                </div>
              </div>

              <button
                onClick={onOpenSources}
                className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#4956d4] hover:text-[#14161a]"
              >
                Configure MCP & Sources <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
