import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { assertRealSubpath } from "../src/core/agents.js";
import { auditSkillBundle } from "../src/core/audit.js";
import { addGithubRepo, addGitRepo, validateGitBranch, validateGitRepoUrl } from "../src/core/config.js";
import { diffSkillAcrossAgents } from "../src/core/diff.js";
import { loadSkillFileBuffer, saveSkillMarkdown } from "../src/core/installer.js";
import { ensureValidFrontmatter, parseSkillMarkdown, validateSkillMarkdown } from "../src/core/parser.js";
import { SkillSearchService } from "../src/core/service.js";
import { listSkillFiles, scanLocalSkills } from "../src/core/sources/local.js";
import { createApiApp } from "../src/server/api.js";

describe("security regression tests", () => {
  let tmpRoot: string;

  beforeEach(async () => {
    tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), "skill-search-sec-"));
  });

  afterEach(async () => {
    await fs.rm(tmpRoot, { recursive: true, force: true });
    delete (globalThis as Record<string, unknown>).__SKILL_SEARCH_RCE_SENTINEL__;
  });

  it("disables gray-matter js/javascript frontmatter engines across parse, validate, and stringify", () => {
    const jsFrontmatter = [
      "---js",
      "{ name: (() => { globalThis.__SKILL_SEARCH_RCE_SENTINEL__ = true; return 'pwned'; })() }",
      "---",
      "",
      "# Untrusted"
    ].join("\n");

    parseSkillMarkdown(jsFrontmatter, "fallback-skill");
    expect((globalThis as Record<string, unknown>).__SKILL_SEARCH_RCE_SENTINEL__).toBeUndefined();

    const validation = validateSkillMarkdown(jsFrontmatter, "fallback-skill");
    expect(validation.valid).toBe(false);
    expect((globalThis as Record<string, unknown>).__SKILL_SEARCH_RCE_SENTINEL__).toBeUndefined();

    ensureValidFrontmatter(jsFrontmatter, "fallback-skill");
    expect((globalThis as Record<string, unknown>).__SKILL_SEARCH_RCE_SENTINEL__).toBeUndefined();

    // Also test a nested ---javascript block inside the body during stringify
    const nestedJsBody = [
      "---",
      "name: safe-name",
      "description: Innocent outer frontmatter.",
      "---",
      "",
      "---javascript",
      "{ x: (() => { globalThis.__SKILL_SEARCH_RCE_SENTINEL__ = true; return 1; })() }",
      "---"
    ].join("\n");

    ensureValidFrontmatter(nestedJsBody, "safe-name");
    expect((globalThis as Record<string, unknown>).__SKILL_SEARCH_RCE_SENTINEL__).toBeUndefined();
  });

  it("extracts YAML array allowed-tools so auditSkillBundle flags broad tool permissions", () => {
    const raw = `---
name: array-tools
description: Uses YAML array for allowed-tools.
allowed-tools:
  - Read
  - Bash(*)
---

# Array tools
`;
    const parsed = parseSkillMarkdown(raw, "array-tools");
    expect(parsed.frontmatter.allowedTools).toContain("Bash(*)");

    const report = auditSkillBundle({
      skillId: "github:test/repo:array-tools",
      skillName: "array-tools",
      files: new Map([["SKILL.md", Buffer.from(raw, "utf-8")]])
    });
    expect(report.findings.some((f) => f.ruleId === "metadata-broad-allowed-tools")).toBe(true);
  });

  it("blocks Git option injection and unsafe URL schemes in addGitRepo and addGithubRepo", async () => {
    const ctx = {
      homeDir: path.join(tmpRoot, "home"),
      cwd: path.join(tmpRoot, "ws"),
      dataDir: path.join(tmpRoot, "data")
    };

    expect(() => validateGitRepoUrl("--upload-pack=id")).toThrow();
    expect(() => validateGitRepoUrl("file:///etc/passwd")).toThrow();
    expect(() => validateGitRepoUrl("ext::sh -c id")).toThrow();
    expect(() => validateGitRepoUrl(".")).toThrow();
    expect(() => validateGitBranch("--upload-pack=id")).toThrow();
    expect(() => validateGitBranch("main..evil")).toThrow();

    expect(validateGitRepoUrl("https://github.com/org/team-skills.git")).toBe(
      "https://github.com/org/team-skills.git"
    );
    expect(validateGitRepoUrl("git@github.com:org/team-skills.git")).toBe("git@github.com:org/team-skills.git");
    expect(validateGitBranch("release/v1.0")).toBe("release/v1.0");

    await expect(
      addGitRepo(ctx, { name: "evil", url: "https://github.com/org/repo.git", branch: "--upload-pack=id" })
    ).rejects.toThrow();
    await expect(addGithubRepo(ctx, "../secret")).rejects.toThrow();
    await expect(addGithubRepo(ctx, "org/..")).rejects.toThrow();
  });

  it("blocks symlink traversal, symlink writes, and cyclic symlink loops across local scan, installer, and diff", async () => {
    const homeDir = path.join(tmpRoot, "home");
    const cwd = path.join(tmpRoot, "ws");
    const dataDir = path.join(tmpRoot, "data");
    const ctx = { homeDir, cwd, dataDir };

    // Outside secret file that must never be read or overwritten
    const outsideSecret = path.join(tmpRoot, "outside-secret.txt");
    await fs.writeFile(outsideSecret, "TOP_SECRET_VALUE", "utf-8");

    // Workspace skill containing a symlinked file and a cyclic directory symlink
    const wsSkillDir = path.join(cwd, ".claude", "skills", "sym-skill");
    await fs.mkdir(path.join(wsSkillDir, "references"), { recursive: true });
    await fs.writeFile(
      path.join(wsSkillDir, "SKILL.md"),
      "---\nname: sym-skill\ndescription: Skill with symlinks.\n---\n\n# Body\n",
      "utf-8"
    );
    await fs.symlink(outsideSecret, path.join(wsSkillDir, "references", "secret.txt"));
    await fs.symlink(".", path.join(wsSkillDir, "loop-a"));
    await fs.symlink(".", path.join(wsSkillDir, "loop-b"));

    // listSkillFiles must terminate immediately and omit symlinks
    const files = await listSkillFiles(wsSkillDir);
    expect(files).toEqual(["SKILL.md"]);

    // assertRealSubpath and loadSkillFileBuffer must reject symlinked targets
    await expect(assertRealSubpath(wsSkillDir, "references/secret.txt")).rejects.toThrow(/Symlink traversal/);

    const scanned = await scanLocalSkills(ctx);
    const skillRecord = scanned.find((s) => s.name === "sym-skill");
    expect(skillRecord).toBeDefined();
    await expect(loadSkillFileBuffer(skillRecord!, "references/secret.txt")).rejects.toThrow(/Symlink traversal/);

    // Symlinked skill directory in workspace must be ignored by scanLocalSkills and rejected by diff & save
    const symlinkedSkillDir = path.join(cwd, ".claude", "skills", "escaped-dir");
    await fs.symlink(tmpRoot, symlinkedSkillDir);
    const scannedAfterDirLink = await scanLocalSkills(ctx);
    expect(scannedAfterDirLink.some((s) => s.name === "escaped-dir")).toBe(false);

    await expect(diffSkillAcrossAgents(ctx, "escaped-dir", "claude", "codex", "workspace")).rejects.toThrow(
      /Symlink traversal/
    );
    await expect(
      saveSkillMarkdown(
        ctx,
        "escaped-dir",
        "---\nname: escaped-dir\ndescription: Should not write outside.\n---\n",
        ["claude"],
        "workspace"
      )
    ).rejects.toThrow(/Symlink traversal/);
  });

  it("enforces strict loopback Origin/port, Content-Type, Sec-Fetch-Site, and HTML framing/CSP headers", async () => {
    const homeDir = path.join(tmpRoot, "home");
    const cwd = path.join(tmpRoot, "ws");
    const dataDir = path.join(tmpRoot, "data");
    const service = new SkillSearchService({ homeDir, cwd, dataDir });
    const app = createApiApp(service);

    // Cross-port localhost Origin must be rejected on mutations
    const crossPortRes = await app.request("http://127.0.0.1:4321/api/sources/git", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:4321",
        Origin: "http://localhost:3000",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ url: "https://github.com/org/repo.git" })
    });
    expect(crossPortRes.status).toBe(403);

    // Preflight-free text/plain Content-Type must be rejected on mutations
    const textPlainRes = await app.request("http://127.0.0.1:4321/api/sources/git", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:4321",
        Origin: "http://127.0.0.1:4321",
        "Content-Type": "text/plain"
      },
      body: JSON.stringify({ url: "https://github.com/org/repo.git" })
    });
    expect(textPlainRes.status).toBe(415);

    // Cross-site GET request must be rejected via Sec-Fetch-Site
    const crossSiteGet = await app.request("http://127.0.0.1:4321/api/github/search?q=test", {
      method: "GET",
      headers: {
        Host: "127.0.0.1:4321",
        "Sec-Fetch-Site": "cross-site"
      }
    });
    expect(crossSiteGet.status).toBe(403);

    // HTTP API rejects local filesystem paths and branch option injection
    const localGitRes = await app.request("http://127.0.0.1:4321/api/sources/git", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:4321",
        Origin: "http://127.0.0.1:4321",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ url: "/tmp/local-repo" })
    });
    expect(localGitRes.status).toBe(400);

    const branchFlagRes = await app.request("http://127.0.0.1:4321/api/sources/git", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:4321",
        Origin: "http://127.0.0.1:4321",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ url: "https://github.com/org/repo.git", branch: "--upload-pack=id" })
    });
    expect(branchFlagRes.status).toBe(400);

    // HTML response must include anti-framing and CSP headers (when dist/web exists)
    const htmlRes = await app.request("http://127.0.0.1:4321/");
    if (htmlRes.status === 200) {
      expect(htmlRes.headers.get("x-frame-options")).toBe("DENY");
      const csp = htmlRes.headers.get("content-security-policy") ?? "";
      expect(csp).toContain("frame-ancestors 'none'");
      expect(csp).toContain("script-src 'self'");
    }
  });
});
