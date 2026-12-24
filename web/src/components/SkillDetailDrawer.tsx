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
      return `<a href="${safeHref}" target="_blank" rel="noopener noreferrer" class="text-accent-deep underline decoration-rule-2 underline-offset-2 hover:decoration-accent"${titleAttr}>${text}</a>`;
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

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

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
    { id: "audit", label: "Trust audit", icon: ShieldCheck }
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Inspect ${skill.name}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-40 flex justify-end bg-scrim backdrop-blur-xs"
    >
      <div className="flex h-full w-full max-w-4xl flex-col border-l border-rule bg-paper shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-rule bg-paper px-6 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-lg font-semibold text-ink">{skill.name}</h2>
              <span className="rounded-sm border border-rule bg-paper-2 px-2 py-0.5 font-mono text-[11px] capitalize text-ink-2">
                {skill.sourceType}
              </span>
              {skill.syncStatus === "diverged" && (
                <span className="inline-flex items-center gap-1 rounded-sm bg-warn-soft px-2 py-0.5 text-[11px] font-medium text-warn-ink">
                  <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                  Diverged
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-muted">{skill.description}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => onInstallClick(skill)}
              className="btn-primary inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Install targets
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close drawer"
              className="btn-secondary flex h-8 w-8 items-center justify-center rounded-md text-ink-2 hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div role="tablist" className="flex items-center gap-1 overflow-x-auto border-b border-rule bg-paper-2 px-6">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  active ? "border-accent text-ink" : "border-transparent text-muted hover:text-ink"
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <div className="space-y-3 py-4" aria-busy="true">
              <div className="h-16 w-full animate-pulse rounded-md bg-paper-2" />
              <div className="h-4 w-2/3 animate-pulse rounded-xs bg-paper-2" />
              <div className="h-4 w-full animate-pulse rounded-xs bg-paper-2" />
              <div className="h-4 w-5/6 animate-pulse rounded-xs bg-paper-2" />
            </div>
          ) : tab === "preview" ? (
            <div className="space-y-5">
              <div className="grid divide-y divide-rule overflow-hidden rounded-md border border-rule bg-paper-2 text-xs sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                {ALL_AGENTS.map((agent) => {
                  const g = skill.installs.global[agent];
                  const w = skill.installs.workspace[agent];
                  return (
                    <div key={agent} className="space-y-1 p-3.5">
                      <div className="flex items-center gap-1.5 font-medium text-ink">
                        <AgentLogo agent={agent} className="h-4 w-4" />
                        {AGENT_META[agent].label}
                      </div>
                      <div className="font-mono text-[11px] text-muted">
                        Global: {g.installed ? `Installed (${g.contentHash?.slice(0, 6)})` : "None"}
                      </div>
                      <div className="font-mono text-[11px] text-muted">
                        Workspace: {w.installed ? `Installed (${w.contentHash?.slice(0, 6)})` : "None"}
                      </div>
                    </div>
                  );
                })}
              </div>

              {(skill.frontmatter.license || skill.frontmatter.compatibility || skill.frontmatter.allowedTools) && (
                <div className="flex flex-wrap gap-2 text-xs">
                  {skill.frontmatter.license && (
                    <span className="rounded-sm border border-rule bg-paper-2 px-2 py-1 text-ink-2">
                      License: {skill.frontmatter.license}
                    </span>
                  )}
                  {skill.frontmatter.compatibility && (
                    <span className="rounded-sm border border-rule bg-paper-2 px-2 py-1 text-ink-2">
                      Compat: {skill.frontmatter.compatibility}
                    </span>
                  )}
                  {skill.frontmatter.allowedTools && (
                    <span className="rounded-sm border border-warn/35 bg-warn-soft px-2 py-1 font-mono text-warn-ink">
                      allowed-tools: {skill.frontmatter.allowedTools}
                    </span>
                  )}
                </div>
              )}

              <article
                className="markdown-preview border-t border-rule pt-4 text-sm"
                dangerouslySetInnerHTML={{ __html: renderedHtml }}
              />
            </div>
          ) : tab === "edit" ? (
            <div className="flex h-full flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule pb-3 text-xs">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-medium text-muted">Save to:</span>
                  {ALL_AGENTS.map((agent) => (
                    <label key={agent} className="flex cursor-pointer items-center gap-1.5 font-medium text-ink">
                      <input
                        type="checkbox"
                        checked={editTargets.includes(agent)}
                        onChange={() =>
                          setEditTargets((prev) =>
                            prev.includes(agent) ? prev.filter((a) => a !== agent) : [...prev, agent]
                          )
                        }
                        className="rounded-xs border-field accent-accent"
                      />
                      <span>{AGENT_META[agent].short}</span>
                    </label>
                  ))}
                  <select
                    aria-label="Edit scope"
                    value={editScope}
                    onChange={(e) => setEditScope(e.target.value as SkillScope)}
                    className="h-8 rounded-md border border-rule-2 bg-key-face px-2.5 text-xs font-medium text-ink"
                  >
                    <option value="global">Global</option>
                    <option value="workspace">Workspace</option>
                  </select>
                </div>

                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSave}
                  className="btn-primary inline-flex h-8 items-center gap-1.5 rounded-md px-3.5 text-xs font-medium whitespace-nowrap"
                >
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  {saving ? "Saving…" : "Save SKILL.md"}
                </button>
              </div>

              <textarea
                aria-label="SKILL.md content"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                spellCheck={false}
                className="code-editor min-h-[460px] flex-1 resize-y rounded-md border border-graphite-2 bg-graphite p-4 text-xs leading-relaxed text-graphite-ink"
              />
            </div>
          ) : tab === "files" ? (
            <div className="grid gap-4 md:grid-cols-[220px_minmax(0,1fr)]">
              <div className="space-y-1 border-r border-rule pr-3">
                {skill.files.map((file) => (
                  <button
                    key={file}
                    type="button"
                    onClick={() => void selectFile(file)}
                    className={`w-full truncate rounded-md px-2.5 py-1.5 text-left font-mono text-xs transition-colors ${
                      selectedFile === file
                        ? "bg-accent-wash font-medium text-accent-deep"
                        : "text-ink-2 hover:bg-paper-2 hover:text-ink"
                    }`}
                  >
                    {file}
                  </button>
                ))}
              </div>
              <div className="overflow-hidden rounded-md border border-graphite-2 bg-graphite">
                <div className="border-b border-graphite-2 bg-graphite-2 px-3.5 py-2 font-mono text-xs text-graphite-ink">
                  {selectedFile}
                </div>
                <pre className="max-h-[520px] overflow-auto p-4 text-xs leading-relaxed text-graphite-ink">
                  {loadingFile ? "Loading file…" : fileContent}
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
                <div className="text-sm text-muted">Running static security and trust audit…</div>
              ) : audit ? (
                <>
                  <div
                    className={`flex items-start gap-3 rounded-md border p-4 ${
                      audit.riskLevel === "high"
                        ? "border-danger/35 bg-danger-soft text-danger-ink"
                        : audit.riskLevel === "medium"
                          ? "border-warn/35 bg-warn-soft text-warn-ink"
                          : "border-ok/30 bg-ok-soft text-ok-ink"
                    }`}
                  >
                    {audit.riskLevel === "high" ? (
                      <AlertOctagon className="h-5 w-5 shrink-0" aria-hidden="true" />
                    ) : audit.riskLevel === "medium" ? (
                      <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                    )}
                    <div className="space-y-1">
                      <div className="text-sm font-semibold capitalize">
                        Trust verdict: {audit.riskLevel} risk ({audit.score}/100)
                      </div>
                      <p className="text-xs">{audit.summary}</p>
                      <p className="font-mono text-[11px]">Inspected files: {audit.inspectedFiles.join(", ")}</p>
                    </div>
                  </div>

                  {audit.findings.length > 0 && (
                    <ul className="divide-y divide-rule border-y border-rule">
                      {audit.findings.map((f, i) => (
                        <li key={i} className="py-3.5 text-xs">
                          <div className="mb-1 flex items-center justify-between gap-2">
                            <span className="font-mono font-medium text-ink">
                              {f.file}
                              {f.line ? `:${f.line}` : ""}
                            </span>
                            <span
                              className={`rounded-sm px-2 py-0.5 text-[11px] font-medium capitalize ${
                                f.severity === "high"
                                  ? "bg-danger-soft text-danger-ink"
                                  : f.severity === "medium"
                                    ? "bg-warn-soft text-warn-ink"
                                    : "bg-paper-2 text-ink-2"
                              }`}
                            >
                              {f.severity}, {f.category}
                            </span>
                          </div>
                          <p className="text-ink-2">{f.message}</p>
                          {f.snippet && (
                            <pre className="mt-2 overflow-x-auto rounded-md bg-graphite p-2.5 font-mono text-[11px] text-code-del-ink">
                              {f.snippet}
                            </pre>
                          )}
                        </li>
                      ))}
                    </ul>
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
