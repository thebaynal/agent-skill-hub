import { describe, expect, it } from "vitest";
import { SkillSearchIndex } from "../src/core/search.js";
import { createEmptyInstalls } from "../src/core/sources/local.js";
import type { SkillRecord } from "../src/core/types.js";

function makeSkill(partial: Partial<SkillRecord> & { id: string; name: string; description: string }): SkillRecord {
  return {
    sourceType: "local",
    sourceRef: "/tmp",
    frontmatter: { name: partial.name, description: partial.description },
    bodyExcerpt: "",
    category: "development",
    tags: [],
    files: ["SKILL.md"],
    hasScripts: false,
    hasReferences: false,
    hasAssets: false,
    installs: createEmptyInstalls(),
    syncStatus: "uninstalled",
    updatedAt: new Date().toISOString(),
    ...partial
  };
}

describe("SkillSearchIndex", () => {
  it("ranks name matches higher than body matches and supports fuzzy typos", () => {
    const s1 = makeSkill({
      id: "github:org/repo:pdf-extractor",
      name: "pdf-extractor",
      description: "Extract tables and text from PDF files.",
      sourceType: "github",
      tags: ["pdf", "documents"]
    });
    const s2 = makeSkill({
      id: "local:report-writer",
      name: "report-writer",
      description: "Write executive markdown reports.",
      bodyExcerpt: "Can export output to pdf format if needed.",
      syncStatus: "synced",
      installs: {
        global: {
          claude: { installed: true },
          codex: { installed: true },
          antigravity: { installed: false }
        },
        workspace: {
          claude: { installed: false },
          codex: { installed: false },
          antigravity: { installed: false }
        }
      }
    });

    const index = new SkillSearchIndex([s1, s2]);

    const pdfHits = index.search({ query: "pdf" });
    expect(pdfHits[0].skill.name).toBe("pdf-extractor");

    // Fuzzy typo match
    const fuzzyHits = index.search({ query: "extrctor" });
    expect(fuzzyHits.some((h) => h.skill.name === "pdf-extractor")).toBe(true);

    // Filter by installedOnly & agent
    const claudeHits = index.search({ agent: "claude", installedOnly: true });
    expect(claudeHits).toHaveLength(1);
    expect(claudeHits[0].skill.name).toBe("report-writer");
  });

  it("deduplicates colliding IDs gracefully without throwing", () => {
    const dup1 = makeSkill({
      id: "github:openai/skills:openai-docs",
      name: "openai-docs",
      description: "First copy",
      sourceType: "github"
    });
    const dup2 = makeSkill({
      id: "github:openai/skills:openai-docs",
      name: "openai-docs",
      description: "Second copy",
      sourceType: "github"
    });

    const index = new SkillSearchIndex([dup1, dup2]);
    expect(index.getAll()).toHaveLength(1);
    expect(index.search({ query: "openai" })).toHaveLength(1);
  });
});
