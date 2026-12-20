import { describe, expect, it } from "vitest";
import { assertSafeSubpath, isValidSkillName, slugifySkillName, validateSkillName } from "../src/core/agents.js";
import { ensureValidFrontmatter, parseSkillMarkdown, validateSkillMarkdown } from "../src/core/parser.js";

describe("agents & path security", () => {
  it("validates Agent Skills spec names", () => {
    expect(isValidSkillName("pdf-extractor")).toBe(true);
    expect(isValidSkillName("a")).toBe(true);
    expect(isValidSkillName("Bad_Name")).toBe(false);
    expect(isValidSkillName("-leading")).toBe(false);
    expect(isValidSkillName("../escape")).toBe(false);
    expect(() => validateSkillName("../evil")).toThrow();
    expect(slugifySkillName("My Custom_Skill!!")).toBe("my-custom-skill");
  });

  it("blocks path traversal in assertSafeSubpath", () => {
    expect(assertSafeSubpath("/tmp/skills/demo", "scripts/run.sh")).toBe("/tmp/skills/demo/scripts/run.sh");
    expect(() => assertSafeSubpath("/tmp/skills/demo", "../other/SKILL.md")).toThrow(/traversal/i);
    expect(() => assertSafeSubpath("/tmp/skills/demo", "/etc/passwd")).toThrow(/Absolute/i);
  });
});

describe("SKILL.md parser & normalizer", () => {
  it("parses valid YAML frontmatter and extracts tags", () => {
    const raw = `---
name: sql-tuning
description: Optimize PostgreSQL queries and indexes.
license: MIT
metadata:
  tags: [postgres, performance]
---

# Query Analysis

Use EXPLAIN ANALYZE before changing indexes.
`;
    const parsed = parseSkillMarkdown(raw, "sql-tuning", "acme/skills");
    expect(parsed.frontmatter.name).toBe("sql-tuning");
    expect(parsed.frontmatter.description).toBe("Optimize PostgreSQL queries and indexes.");
    expect(parsed.frontmatter.license).toBe("MIT");
    expect(parsed.tags).toContain("postgres");
    expect(parsed.tags).toContain("acme");
    expect(parsed.hadFrontmatter).toBe(true);
  });

  it("normalizes Claude skills without frontmatter into Antigravity-valid SKILL.md", () => {
    const raw = `# Release Helper

Automates semantic version bumps and changelog generation.
`;
    const validationBefore = validateSkillMarkdown(raw, "release-helper");
    expect(validationBefore.valid).toBe(false);

    const normalized = ensureValidFrontmatter(raw, "release-helper");
    const validationAfter = validateSkillMarkdown(normalized, "release-helper");
    expect(validationAfter.valid).toBe(true);
    expect(validationAfter.frontmatter.name).toBe("release-helper");
    expect(validationAfter.frontmatter.description).toContain("Automates semantic version bumps");
  });
});
