import matter from "gray-matter";
import { isValidSkillName, slugifySkillName } from "./agents.js";
import type { SkillFrontmatter } from "./types.js";

/**
 * Restrict gray-matter to safe YAML parsing only.
 * Disables gray-matter's default `js` / `javascript` engines which call `eval()` on untrusted input.
 */
const SAFE_MATTER_OPTIONS = {
  engines: {
    js: () => {
      throw new Error("JavaScript frontmatter engine is disabled for security.");
    },
    javascript: () => {
      throw new Error("JavaScript frontmatter engine is disabled for security.");
    }
  }
};

export interface ParsedSkillDocument {
  frontmatter: SkillFrontmatter;
  body: string;
  bodyExcerpt: string;
  tags: string[];
  hadFrontmatter: boolean;
}

export interface SkillValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  frontmatter: SkillFrontmatter;
}

function extractFirstParagraph(body: string): string {
  const lines = body.split(/\r?\n/);
  const paragraphLines: string[] = [];
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (paragraphLines.length > 0) break;
      continue;
    }
    if (line.startsWith("#") || line.startsWith("```") || line.startsWith("---")) {
      if (paragraphLines.length > 0) break;
      continue;
    }
    paragraphLines.push(line);
  }
  const summary = paragraphLines.join(" ").replace(/\s+/g, " ").trim();
  return summary.slice(0, 300) || "Agent skill instructions.";
}

export function extractTags(
  frontmatter: SkillFrontmatter,
  body: string,
  sourceRef?: string
): string[] {
  const tags = new Set<string>();

  if (frontmatter.metadata && typeof frontmatter.metadata === "object") {
    const rawTags = frontmatter.metadata.tags;
    if (Array.isArray(rawTags)) {
      for (const t of rawTags) {
        if (typeof t === "string" && t.trim()) tags.add(t.trim().toLowerCase());
      }
    } else if (typeof rawTags === "string") {
      for (const t of rawTags.split(",")) {
        if (t.trim()) tags.add(t.trim().toLowerCase());
      }
    }
    if (typeof frontmatter.metadata.category === "string" && frontmatter.metadata.category.trim()) {
      tags.add(frontmatter.metadata.category.trim().toLowerCase());
    }
  }

  for (const token of frontmatter.name.split("-")) {
    if (token.length >= 2) tags.add(token.toLowerCase());
  }

  if (sourceRef && sourceRef.includes("/")) {
    const repoOwner = sourceRef.split("/")[0]?.toLowerCase();
    if (repoOwner && /^[a-z0-9-]+$/.test(repoOwner)) {
      tags.add(repoOwner);
    }
  }

  const headingMatches = body.matchAll(/^#{1,3}\s+(.+)$/gm);
  let headingCount = 0;
  for (const match of headingMatches) {
    if (headingCount++ >= 6) break;
    const words = match[1]
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
    for (const w of words.slice(0, 3)) {
      tags.add(w);
    }
  }

  return Array.from(tags).slice(0, 20);
}

const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "this",
  "that",
  "from",
  "into",
  "when",
  "use",
  "using",
  "guide",
  "instructions",
  "overview",
  "steps",
  "example",
  "examples",
  "notes"
]);

export function parseSkillMarkdown(
  raw: string,
  fallbackName: string,
  sourceRef?: string
): ParsedSkillDocument {
  const hasFrontmatterBlock = /^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/.test(raw);
  let data: Record<string, unknown> = {};
  let body = raw;

  try {
    const parsed = matter(raw, SAFE_MATTER_OPTIONS);
    data = (parsed.data && typeof parsed.data === "object" ? parsed.data : {}) as Record<string, unknown>;
    body = parsed.content.trim();
  } catch {
    body = raw.trim();
  }

  const rawName = typeof data.name === "string" && data.name.trim() ? data.name.trim() : fallbackName;
  const name = isValidSkillName(rawName) ? rawName : slugifySkillName(rawName);
  const description =
    typeof data.description === "string" && data.description.trim()
      ? data.description.trim().replace(/\s+/g, " ")
      : extractFirstParagraph(body);

  const rawAllowedTools = data["allowed-tools"];
  const normalizedAllowedTools =
    typeof rawAllowedTools === "string" && rawAllowedTools.trim()
      ? rawAllowedTools.trim()
      : Array.isArray(rawAllowedTools)
        ? rawAllowedTools
            .filter((item): item is string => typeof item === "string" && Boolean(item.trim()))
            .map((item) => item.trim())
            .join(" ")
        : "";

  const frontmatter: SkillFrontmatter = {
    name,
    description,
    ...(typeof data.license === "string" && data.license.trim() ? { license: data.license.trim() } : {}),
    ...(typeof data.compatibility === "string" && data.compatibility.trim()
      ? { compatibility: data.compatibility.trim() }
      : {}),
    ...(normalizedAllowedTools ? { allowedTools: normalizedAllowedTools } : {}),
    ...(data.metadata && typeof data.metadata === "object"
      ? { metadata: data.metadata as Record<string, unknown> }
      : {})
  };

  return {
    frontmatter,
    body,
    bodyExcerpt: body.slice(0, 2000),
    tags: extractTags(frontmatter, body, sourceRef),
    hadFrontmatter: hasFrontmatterBlock
  };
}

export function ensureValidFrontmatter(raw: string, skillName: string): string {
  const parsed = parseSkillMarkdown(raw, skillName);
  let existingData: Record<string, unknown> = {};
  let body = parsed.body;
  try {
    const fm = matter(raw, SAFE_MATTER_OPTIONS);
    if (fm.data && typeof fm.data === "object") {
      existingData = { ...(fm.data as Record<string, unknown>) };
    }
    body = fm.content.replace(/^\r?\n+/, "");
  } catch {
    body = raw;
  }

  const normalizedData: Record<string, unknown> = {
    ...existingData,
    name: skillName,
    description:
      typeof existingData.description === "string" && existingData.description.trim()
        ? existingData.description.trim()
        : parsed.frontmatter.description
  };

  // Pass an object `{ content }` so gray-matter never re-parses the body for frontmatter engines
  return matter.stringify(
    { content: body.endsWith("\n") ? body : `${body}\n` },
    normalizedData,
    SAFE_MATTER_OPTIONS
  );
}

export function validateSkillMarkdown(raw: string, expectedName?: string): SkillValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const hasFm = /^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/.test(raw);

  if (!hasFm) {
    errors.push("Missing YAML frontmatter block (required by Antigravity and the Agent Skills spec).");
  }

  let data: Record<string, unknown> = {};
  let body = raw;
  try {
    const parsed = matter(raw, SAFE_MATTER_OPTIONS);
    data = (parsed.data && typeof parsed.data === "object" ? parsed.data : {}) as Record<string, unknown>;
    body = parsed.content.trim();
  } catch (err) {
    errors.push(`Invalid YAML frontmatter syntax: ${err instanceof Error ? err.message : String(err)}`);
  }

  const name = typeof data.name === "string" ? data.name.trim() : "";
  const description = typeof data.description === "string" ? data.description.trim() : "";

  if (!name) {
    errors.push('Frontmatter field "name" is required.');
  } else if (!isValidSkillName(name)) {
    errors.push('Frontmatter "name" must be lowercase alphanumeric with hyphens (1-64 chars).');
  } else if (expectedName && name !== expectedName) {
    warnings.push(`Frontmatter "name" ("${name}") does not match skill directory name ("${expectedName}"). Antigravity requires them to match.`);
  }

  if (!description) {
    errors.push('Frontmatter field "description" is required and must be non-empty.');
  } else if (description.length > 1024) {
    warnings.push(`Frontmatter "description" is ${description.length} chars (spec max is 1024).`);
  }

  if (!body) {
    warnings.push("SKILL.md body is empty.");
  }

  const fallback = expectedName || name || "unnamed-skill";
  const parsedDoc = parseSkillMarkdown(raw, fallback);

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    frontmatter: parsedDoc.frontmatter
  };
}
