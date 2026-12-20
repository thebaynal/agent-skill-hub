import { useEffect, useMemo, useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileCode2,
  GitCompare,
  Save,
  ShieldCheck,
  X
} from "lucide-react";
import { Marked } from "marked";
import { api } from "../api";
import {
  AGENT_META,
  ALL_AGENTS,
  type AgentId,
  type AuditReport,
  type SkillRecord,
  type SkillScope
} from "../types";
import { AgentLogo } from "./AiLogos";
import { SkillDiffView } from "./SkillDiffView";

type DrawerTab = "preview" | "edit" | "files" | "diff" | "audit";

interface SkillDetailDrawerProps {
  skill: SkillRecord;
  initialTab?: DrawerTab;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onInstallClick: (skill: SkillRecord) => void;
  onNotify: (msg: string, tone?: "ok" | "error") => void;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const safeMarked = new Marked({
  gfm: true,
  breaks: false,
  renderer: {
    html(token) {
      return escapeHtml(token.raw ?? "");
    },
    link({ href, title, text }) {
      const safeHref = href && /^https?:\/\//i.test(href) ? escapeHtml(href) : "#";
      const titleAttr = title ? ` title="${escapeHtml(title)}"` : "";
      return `<a href="${safeHref}" target="_blank" rel="noopener noreferrer" class="text-[#4956d4] underline hover:text-[#14161a]"${titleAttr}>${text}</a>`;
    }
  }
});

function stripFrontmatter(md: string): string {
  return md.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");
}

export function SkillDetailDrawer({
  skill,
  initialTab = "preview",
  onClose,
  onRefresh,
  onInstallClick,
  onNotify
}: SkillDetailDrawerProps) {
  const [tab, setTab] = useState<DrawerTab>(initialTab);
  const [markdown, setMarkdown] = useState("");
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editScope, setEditScope] = useState<SkillScope>("global");
  const [editTargets, setEditTargets] = useState<AgentId[]>(() => {
    const installed = ALL_AGENTS.filter(
      (a) => skill.installs.global[a].installed && !skill.installs.global[a].readOnly
    );
    return installed.length > 0 ? installed : ["claude", "codex", "antigravity"];
  });

  const [selectedFile, setSelectedFile] = useState<string>("SKILL.md");
  const [fileContent, setFileContent] = useState<string>("");
  const [loadingFile, setLoadingFile] = useState(false);

  const [audit, setAudit] = useState<AuditReport | null>(null);
  const [loadingAudit, setLoadingAudit] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, skill.id]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setAudit(null);
    api
      .getDetail(skill.id)
      .then((res) => {
        if (!active) return;
        setMarkdown(res.markdown);
        setDraft(res.markdown);
        setSelectedFile("SKILL.md");
        setFileContent(res.markdown);
      })
      .catch((err) => {
        if (active) onNotify(err instanceof Error ? err.message : String(err), "error");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [skill.id]);

  useEffect(() => {
    if (tab === "audit" && !audit && !loadingAudit) {
      setLoadingAudit(true);
      api
        .auditSkill(skill.id)
        .then(setAudit)
        .catch((err) => onNotify(err instanceof Error ? err.message : String(err), "error"))
        .finally(() => setLoadingAudit(false));
    }
  }, [tab, audit, loadingAudit, skill.id]);

  async function selectFile(relPath: string) {
    setSelectedFile(relPath);
    setLoadingFile(true);
    try {
      const res = await api.getFile(skill.id, relPath);
      setFileContent(res.content);
    } catch (err) {
      setFileContent(`Error reading file: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setLoadingFile(false);
    }
  }

  async function handleSave() {
    if (editTargets.length === 0) {
      onNotify("Select at least one target agent to save SKILL.md.", "error");
      return;
    }
    setSaving(true);
    try {
      await api.saveMarkdown(skill.name, draft, editTargets, editScope);
      setMarkdown(draft);
      onNotify(
        `Saved SKILL.md for "${skill.name}" to ${editTargets.map((a) => AGENT_META[a].short).join(", ")} (${editScope}).`
      );
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setSaving(false);
    }
  }

  const renderedHtml = useMemo(() => {
    const body = stripFrontmatter(markdown);
    return String(safeMarked.parse(body || "_No instructions body._"));
  }, [markdown]);

  const installedGlobalAgents = ALL_AGENTS.filter((a) => skill.installs.global[a].installed);
  const diffFrom: AgentId = installedGlobalAgents[0] ?? "claude";
  const diffTo: AgentId = installedGlobalAgents[1] ?? (diffFrom === "antigravity" ? "codex" : "antigravity");

  const tabs: Array<{ id: DrawerTab; label: string; icon: typeof Eye }> = [
    { id: "preview", label: "Preview", icon: Eye },
    { id: "edit", label: "Edit SKILL.md", icon: Edit3 },
    { id: "files", label: `Files (${skill.files.length})`, icon: FileCode2 },
    { id: "diff", label: "Diff", icon: GitCompare },
    { id: "audit", label: "Trust Audit", icon: ShieldCheck }
  ];

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-[#14161a]/35 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-4xl flex-col border-l border-white/80 bg-[#eceef2] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-black/[0.07] bg-white/85 px-6 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-lg font-bold text-[#14161a]">{skill.name}</h2>
              <span className="rounded-full border border-black/10 bg-[#f4f5f8] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#4b5563]">
                {skill.sourceType}
              </span>
              {skill.syncStatus === "diverged" && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#f59e0b]/40 bg-[#f59e0b]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#b45309]">
                  <AlertTriangle className="h-3 w-3" />
                  Diverged
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-[#5c6473]">{skill.description}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              onClick={() => onInstallClick(skill)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#14161a] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#2a2f3a]"
            >
              <Download className="h-3.5 w-3.5" />
              Install / Targets
            </button>
            <button
              onClick={onClose}
              className="rounded-xl border border-black/10 bg-white p-1.5 text-[#5c6473] hover:text-[#14161a]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto border-b border-black/[0.07] bg-white/60 px-6 pt-2">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold transition ${
                  active
                    ? "border-[#6e7bf2] text-[#14161a]"
                    : "border-transparent text-[#6b7280] hover:text-[#14161a]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <div className="text-sm text-[#5c6473]">Loading SKILL.md...</div>
          ) : tab === "preview" ? (
            <div className="space-y-4">
              <div className="grid gap-3 rounded-2xl border border-white bg-white/90 p-4 text-xs shadow-xs sm:grid-cols-3">
                {ALL_AGENTS.map((agent) => {
                  const g = skill.installs.global[agent];
                  const w = skill.installs.workspace[agent];
                  return (
                    <div key={agent} className="space-y-1">
                      <div className="flex items-center gap-1.5 font-semibold text-[#14161a]">
                        <AgentLogo agent={agent} className="h-4 w-4" />
                        {AGENT_META[agent].label}
                      </div>
                      <div className="font-mono text-[11px] text-[#5c6473]">
                        Global: {g.installed ? `Installed (${g.contentHash?.slice(0, 6)})` : "—"}
                      </div>
                      <div className="font-mono text-[11px] text-[#5c6473]">
                        Workspace: {w.installed ? `Installed (${w.contentHash?.slice(0, 6)})` : "—"}
                      </div>
                    </div>
                  );
                })}
              </div>

              {(skill.frontmatter.license || skill.frontmatter.compatibility || skill.frontmatter.allowedTools) && (
                <div className="flex flex-wrap gap-2 text-xs">
                  {skill.frontmatter.license && (
                    <span className="rounded-full border border-black/10 bg-white px-2.5 py-1 text-[#374151]">
                      License: {skill.frontmatter.license}
                    </span>
                  )}
                  {skill.frontmatter.compatibility && (
                    <span className="rounded-full border border-black/10 bg-white px-2.5 py-1 text-[#374151]">
                      Compat: {skill.frontmatter.compatibility}
                    </span>
                  )}
                  {skill.frontmatter.allowedTools && (
                    <span className="rounded-full border border-[#f59e0b]/40 bg-[#f59e0b]/15 px-2.5 py-1 font-mono text-[#92400e]">
                      allowed-tools: {skill.frontmatter.allowedTools}
                    </span>
                  )}
                </div>
              )}

              <article
                className="markdown-preview rounded-2xl border border-white bg-white/95 p-6 text-sm shadow-xs"
                dangerouslySetInnerHTML={{ __html: renderedHtml }}
              />
            </div>
          ) : tab === "edit" ? (
            <div className="flex h-full flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white bg-white/90 p-3.5 text-xs shadow-xs">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-semibold text-[#5c6473]">Save to:</span>
                  {ALL_AGENTS.map((agent) => (
                    <label key={agent} className="flex cursor-pointer items-center gap-1.5 font-medium text-[#14161a]">
                      <input
                        type="checkbox"
                        checked={editTargets.includes(agent)}
                        onChange={() =>
                          setEditTargets((prev) =>
                            prev.includes(agent) ? prev.filter((a) => a !== agent) : [...prev, agent]
                          )
                        }
                        className="rounded border-black/20"
                      />
                      <span>{AGENT_META[agent].short}</span>
                    </label>
                  ))}
                  <select
                    value={editScope}
                    onChange={(e) => setEditScope(e.target.value as SkillScope)}
                    className="rounded-xl border border-black/10 bg-[#f4f5f8] px-2.5 py-1 text-xs font-medium text-[#14161a]"
                  >
                    <option value="global">Global</option>
                    <option value="workspace">Workspace</option>
                  </select>
                </div>

                <button
                  disabled={saving}
                  onClick={handleSave}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#6e7bf2] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#5865e8] disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  {saving ? "Saving..." : "Save SKILL.md"}
                </button>
              </div>

              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                spellCheck={false}
                className="code-editor min-h-[460px] flex-1 resize-none rounded-2xl border border-black/10 bg-[#171a22] p-4 text-xs leading-relaxed text-slate-100 focus:border-[#6e7bf2] focus:outline-none"
              />
            </div>
          ) : tab === "files" ? (
            <div className="grid gap-4 md:grid-cols-[220px_1fr]">
              <div className="space-y-1 rounded-2xl border border-white bg-white/90 p-2 shadow-xs">
                {skill.files.map((file) => (
                  <button
                    key={file}
                    onClick={() => void selectFile(file)}
                    className={`w-full truncate rounded-xl px-2.5 py-1.5 text-left font-mono text-xs transition ${
                      selectedFile === file
                        ? "bg-[#6e7bf2]/15 font-semibold text-[#4956d4]"
                        : "text-[#5c6473] hover:bg-black/[0.04] hover:text-[#14161a]"
                    }`}
                  >
                    {file}
                  </button>
                ))}
              </div>
              <div className="overflow-hidden rounded-2xl border border-black/10 bg-[#171a22]">
                <div className="border-b border-white/10 bg-[#1f2430] px-3.5 py-2 font-mono text-xs text-slate-200">
                  {selectedFile}
                </div>
                <pre className="max-h-[520px] overflow-auto p-4 text-xs leading-relaxed text-slate-100">
                  {loadingFile ? "Loading file..." : fileContent}
                </pre>
              </div>
            </div>
          ) : tab === "diff" ? (
            <SkillDiffView
              skillName={skill.name}
              initialFrom={diffFrom}
              initialTo={diffTo}
              onSynced={onRefresh}
              onNotify={onNotify}
            />
          ) : (
            <div className="space-y-4">
              {loadingAudit ? (
                <div className="text-sm text-[#5c6473]">Running static security & trust audit...</div>
              ) : audit ? (
                <>
                  <div
                    className={`flex items-start gap-3 rounded-2xl border p-4 ${
                      audit.riskLevel === "high"
                        ? "border-rose-500/35 bg-rose-50 text-rose-900"
                        : audit.riskLevel === "medium"
                          ? "border-[#f59e0b]/40 bg-amber-50 text-amber-900"
                          : "border-emerald-600/30 bg-emerald-50 text-emerald-900"
                    }`}
                  >
                    {audit.riskLevel === "high" ? (
                      <AlertOctagon className="h-5 w-5 shrink-0 text-rose-600" />
                    ) : audit.riskLevel === "medium" ? (
                      <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
                    ) : (
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                    )}
                    <div className="space-y-1">
                      <div className="text-sm font-bold">
                        Trust Verdict: {audit.riskLevel.toUpperCase()} RISK ({audit.score}/100)
                      </div>
                      <p className="text-xs opacity-90">{audit.summary}</p>
                      <p className="font-mono text-[11px] opacity-75">
                        Inspected files: {audit.inspectedFiles.join(", ")}
                      </p>
                    </div>
                  </div>

                  {audit.findings.length > 0 && (
                    <div className="space-y-2.5">
                      {audit.findings.map((f, i) => (
                        <div key={i} className="rounded-2xl border border-white bg-white p-4 text-xs shadow-xs">
                          <div className="mb-1 flex items-center justify-between gap-2">
                            <span className="font-mono font-semibold text-[#14161a]">
                              {f.file}
                              {f.line ? `:${f.line}` : ""}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                                f.severity === "high"
                                  ? "bg-rose-100 text-rose-700"
                                  : f.severity === "medium"
                                    ? "bg-amber-100 text-amber-800"
                                    : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {f.severity} • {f.category}
                            </span>
                          </div>
                          <p className="text-[#374151]">{f.message}</p>
                          {f.snippet && (
                            <pre className="mt-2 overflow-x-auto rounded-xl bg-[#171a22] p-2.5 font-mono text-[11px] text-rose-300">
                              {f.snippet}
                            </pre>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
