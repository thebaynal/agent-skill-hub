import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { z } from "zod";
import { validateGitBranch, validateGitRepoUrl } from "../core/config.js";
import { SkillSearchService } from "../core/service.js";
import type { AgentId, SkillCategory, SkillScope, SyncStatus } from "../core/types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIST_DIR = path.resolve(__dirname, "..", "web");

const AgentSchema = z.enum(["claude", "codex", "antigravity"]);
const ScopeSchema = z.enum(["global", "workspace"]);

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2"
};

const HTML_SECURITY_HEADERS: Record<string, string> = {
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'"
  ].join("; ")
};

function isLoopbackHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return lower === "127.0.0.1" || lower === "localhost" || lower === "[::1]" || lower === "::1";
}

function isLocalOrigin(value: string, requestHost: string | undefined, requestUrl: string): boolean {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    if (!isLoopbackHost(parsed.hostname)) return false;

    const targetHost = requestHost?.trim() || new URL(requestUrl).host;
    if (targetHost) {
      const targetUrl = new URL(`http://${targetHost}`);
      const originPort = parsed.port || (parsed.protocol === "https:" ? "443" : "80");
      const targetPort = targetUrl.port || "80";
      if (originPort !== targetPort) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

function isLocalHostHeader(value: string | undefined): boolean {
  if (!value) return true;
  try {
    const parsed = new URL(`http://${value.trim()}`);
    return isLoopbackHost(parsed.hostname);
  } catch {
    return false;
  }
}

export function createApiApp(service: SkillSearchService): Hono {
  const app = new Hono();

  // Loopback CSRF, cross-port, and DNS-rebinding protection
  app.use("/api/*", async (c, next) => {
    const method = c.req.method.toUpperCase();
    const host = c.req.header("host");
    if (!isLocalHostHeader(host)) {
      return c.json({ error: "Forbidden host header" }, 403);
    }

    const secFetchSite = c.req.header("sec-fetch-site")?.toLowerCase();
    if (secFetchSite === "cross-site") {
      return c.json({ error: "Cross-site API request rejected" }, 403);
    }

    const origin = c.req.header("origin");
    if (origin && !isLocalOrigin(origin, host, c.req.url)) {
      return c.json({ error: "Cross-origin or cross-port request rejected" }, 403);
    }

    if (method !== "GET" && method !== "HEAD" && method !== "OPTIONS") {
      if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "none") {
        return c.json({ error: "Cross-origin mutation rejected" }, 403);
      }
      const contentType = c.req.header("content-type")?.toLowerCase() ?? "";
      if (!contentType.startsWith("application/json")) {
        return c.json({ error: "Mutations require Content-Type: application/json" }, 415);
      }
    }

    await next();
  });

  app.get("/api/health", (c) => c.json({ ok: true, service: "skill-search", version: "0.1.0" }));

  app.get("/api/skills", async (c) => {
    try {
      const query = c.req.query("q") ?? undefined;
      const source = c.req.query("source") as "all" | "local" | "remote" | "git" | "github" | "registry" | undefined;
      const category = c.req.query("category") as SkillCategory | "all" | undefined;
      const agent = c.req.query("agent") as AgentId | undefined;
      const installedOnly = c.req.query("installedOnly") === "true";
      const syncStatus = c.req.query("syncStatus") as SyncStatus | undefined;
      const limitParam = c.req.query("limit");
      const limit = limitParam ? Number.parseInt(limitParam, 10) : 200;

      const [results, catSummary] = await Promise.all([
        service.search({
          query,
          source,
          category,
          agent,
          installedOnly,
          syncStatus,
          limit: Number.isFinite(limit) ? limit : 200
        }),
        service.getCategorySummary()
      ]);
      return c.json({
        count: results.length,
        results,
        categories: catSummary.categories,
        categoryCounts: catSummary.counts
      });
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : String(err) }, 500);
    }
  });

  app.get("/api/github/search", async (c) => {
    const q = c.req.query("q") ?? "";
    const limitParam = c.req.query("limit");
    const limit = limitParam ? Math.min(40, Math.max(1, Number.parseInt(limitParam, 10) || 24)) : 24;
    try {
      const result = await service.searchGitHubLive(q, limit);
      return c.json(result);
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : String(err) }, 500);
    }
  });

  app.post("/api/github/track", async (c) => {
    const schema = z.object({ repo: z.string().min(3) });
    const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) return c.json({ error: "Provide { repo: 'owner/repo' }" }, 400);
    try {
      const result = await service.trackAndRefreshGithubRepo(parsed.data.repo);
      return c.json(result);
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
    }
  });

  app.get("/api/sources/recommended", async (c) => {
    const packs = await service.getRecommendedPacks();
    return c.json({ packs });
  });

  app.get("/api/skills/detail", async (c) => {
    const id = c.req.query("id");
    if (!id) return c.json({ error: "Missing query param: id" }, 400);
    try {
      const detail = await service.getSkillDetail(id);
      return c.json(detail);
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : String(err) }, 404);
    }
  });

  app.get("/api/skills/file", async (c) => {
    const id = c.req.query("id");
    const relPath = c.req.query("path");
    if (!id || !relPath) {
      return c.json({ error: "Missing required query params: id and path" }, 400);
    }
    try {
      const file = await service.getSkillFile(id, relPath);
      return c.json(file);
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
    }
  });

  app.get("/api/skills/audit", async (c) => {
    const id = c.req.query("id");
    if (!id) return c.json({ error: "Missing query param: id" }, 400);
    try {
      const report = await service.audit(id);
      return c.json(report);
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
    }
  });

  app.get("/api/skills/diff", async (c) => {
    const skillName = c.req.query("name");
    const fromParsed = AgentSchema.safeParse(c.req.query("from"));
    const toParsed = AgentSchema.safeParse(c.req.query("to"));
    const scopeParsed = ScopeSchema.safeParse(c.req.query("scope") ?? "global");

    if (!skillName || !fromParsed.success || !toParsed.success || !scopeParsed.success) {
      return c.json({ error: "Invalid diff parameters. Provide name, from, to, and optional scope." }, 400);
    }

    try {
      const result = await service.diff(skillName, fromParsed.data, toParsed.data, scopeParsed.data);
      return c.json(result);
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
    }
  });

  app.post("/api/skills/install", async (c) => {
    const schema = z.object({
      id: z.string().min(1),
      targets: z.array(AgentSchema).min(1),
      scope: ScopeSchema.default("global"),
      acknowledgeRisk: z.boolean().optional()
    });
    const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) {
      return c.json({ error: "Invalid request body", details: parsed.error.flatten() }, 400);
    }

    try {
      const result = await service.install(parsed.data.id, {
        targets: parsed.data.targets,
        scope: parsed.data.scope,
        acknowledgeRisk: parsed.data.acknowledgeRisk
      });
      return c.json(result, result.blockedByAudit ? 409 : 200);
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
    }
  });

  app.delete("/api/skills/:name", async (c) => {
    const name = c.req.param("name");
    const schema = z.object({
      targets: z.array(AgentSchema).min(1),
      scope: ScopeSchema.default("global")
    });
    const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) {
      return c.json({ error: "Invalid request body", details: parsed.error.flatten() }, 400);
    }
    try {
      const results = await service.uninstall(name, parsed.data.targets, parsed.data.scope);
      return c.json({ name, results });
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
    }
  });

  app.put("/api/skills/:name/content", async (c) => {
    const name = c.req.param("name");
    const schema = z.object({
      content: z.string().min(1),
      targets: z.array(AgentSchema).min(1),
      scope: ScopeSchema.default("global")
    });
    const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) {
      return c.json({ error: "Invalid request body", details: parsed.error.flatten() }, 400);
    }
    try {
      const result = await service.saveMarkdown(
        name,
        parsed.data.content,
        parsed.data.targets,
        parsed.data.scope
      );
      return c.json(result);
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
    }
  });

  app.post("/api/skills/sync", async (c) => {
    const schema = z.object({
      from: AgentSchema,
      to: z.array(AgentSchema).min(1),
      skillName: z.string().optional(),
      scope: ScopeSchema.default("global")
    });
    const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) {
      return c.json({ error: "Invalid request body", details: parsed.error.flatten() }, 400);
    }
    try {
      const scope: SkillScope = parsed.data.scope;
      if (parsed.data.skillName) {
        const result = await service.sync(parsed.data.skillName, parsed.data.from, parsed.data.to, scope);
        return c.json(result);
      }
      const results = await service.syncAllFrom(parsed.data.from, parsed.data.to, scope);
      return c.json({ syncedCount: results.length, results });
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
    }
  });

  app.post("/api/index/refresh", async (c) => {
    const body = await c.req.json().catch(() => ({}));
    const includeRemote = body?.includeRemote !== false;
    const forceRemote = Boolean(body?.forceRemote);
    try {
      const summary = await service.refresh({ includeRemote, forceRemote });
      return c.json(summary);
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : String(err) }, 500);
    }
  });

  app.get("/api/sources", async (c) => {
    const config = await service.getConfig();
    return c.json(config);
  });

  app.post("/api/sources/github", async (c) => {
    const schema = z.object({ repo: z.string().min(3) });
    const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) return c.json({ error: "Provide { repo: 'owner/repo' }" }, 400);
    try {
      const config = await service.addGithubRepo(parsed.data.repo);
      return c.json(config);
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
    }
  });

  app.post("/api/sources/git", async (c) => {
    const schema = z.object({
      name: z.string().optional().default(""),
      url: z.string().min(1),
      branch: z.string().optional()
    });
    const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) return c.json({ error: "Provide { url, name?, branch? }" }, 400);
    try {
      // HTTP API strictly requires remote Git URLs (no local paths or option flags)
      const safeUrl = validateGitRepoUrl(parsed.data.url, { allowLocalPath: false });
      const safeBranch = parsed.data.branch?.trim() ? validateGitBranch(parsed.data.branch) : undefined;
      const config = await service.addGitRepo({
        name: parsed.data.name,
        url: safeUrl,
        ...(safeBranch ? { branch: safeBranch } : {})
      });
      return c.json(config);
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
    }
  });

  app.post("/api/sources/registry", async (c) => {
    const schema = z.object({
      name: z.string().optional().default(""),
      url: z.string().url()
    });
    const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) return c.json({ error: "Provide { url, name? }" }, 400);
    try {
      const config = await service.addRegistry(parsed.data);
      return c.json(config);
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
    }
  });

  app.delete("/api/sources", async (c) => {
    const schema = z.object({ ref: z.string().min(1) });
    const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) return c.json({ error: "Provide { ref }" }, 400);
    try {
      const config = await service.removeSource(parsed.data.ref);
      return c.json(config);
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
    }
  });

  app.get("/api/setup/status", async (c) => {
    const agents = await service.getAgentSetupStatus();
    return c.json({ agents });
  });

  app.post("/api/setup/apply", async (c) => {
    const schema = z.object({
      agents: z.array(AgentSchema).min(1),
      dryRun: z.boolean().optional(),
      antigravityPlugin: z.boolean().optional()
    });
    const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) return c.json({ error: "Invalid setup payload" }, 400);
    try {
      const actions = await service.applySetup(parsed.data);
      return c.json({ actions });
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
    }
  });

  // Static Web UI serving (from dist/web/)
  app.get("*", async (c) => {
    const reqPath = c.req.path === "/" ? "/index.html" : c.req.path;
    const safeRel = reqPath.replace(/^\/+/, "");
    const candidate = path.resolve(WEB_DIST_DIR, safeRel);

    if (candidate === WEB_DIST_DIR || candidate.startsWith(WEB_DIST_DIR + path.sep)) {
      try {
        const stat = await fs.stat(candidate);
        if (stat.isFile()) {
          const buf = await fs.readFile(candidate);
          const ext = path.extname(candidate).toLowerCase();
          const headers: Record<string, string> = {
            "Content-Type": MIME_TYPES[ext] ?? "application/octet-stream",
            "X-Content-Type-Options": "nosniff",
            ...(ext === ".html" ? HTML_SECURITY_HEADERS : {})
          };
          return new Response(buf, { status: 200, headers });
        }
      } catch {
        // SPA fallback below
      }
    }

    try {
      const indexHtml = await fs.readFile(path.join(WEB_DIST_DIR, "index.html"), "utf-8");
      return c.html(indexHtml, 200, HTML_SECURITY_HEADERS);
    } catch {
      return c.text(
        "Web UI assets not built yet. Run `npm run build` first, or run `npm run dev:web` for Vite dev mode.",
        503
      );
    }
  });

  return app;
}

export async function startWebServer(
  service = new SkillSearchService(),
  port = 4321
): Promise<{ url: string; close: () => void }> {
  await service.ensureLoaded();
  const app = createApiApp(service);
  const server = serve({
    fetch: app.fetch,
    hostname: "127.0.0.1",
    port
  });
  const url = `http://127.0.0.1:${port}`;
  console.log(`skill-search Web UI & API running at ${url}`);
  return {
    url,
    close: () => server.close()
  };
}
