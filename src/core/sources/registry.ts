import { slugifySkillName } from "../agents.js";
import { categorizeSkill } from "../categories.js";
import { parseSkillMarkdown } from "../parser.js";
import type { RegistrySource, SkillRecord } from "../types.js";
import { createEmptyInstalls } from "./local.js";

interface RawRegistryEntry {
  name?: string;
  description?: string;
  rawBaseUrl?: string;
  skillMdUrl?: string;
  skillMd?: string;
  files?: string[];
  tags?: string[];
  license?: string;
}

interface RawRegistryManifest {
  skills?: RawRegistryEntry[];
}

export async function fetchRegistrySkills(source: RegistrySource): Promise<SkillRecord[]> {
  const resp = await fetch(source.url, {
    headers: {
      Accept: "application/json",
      "User-Agent": "skill-search/0.1.0"
    }
  });
  if (!resp.ok) {
    throw new Error(`Registry fetch failed (${resp.status}) for ${source.url}`);
  }

  const data = (await resp.json()) as RawRegistryManifest;
  const entries = Array.isArray(data.skills) ? data.skills : [];
  const now = new Date().toISOString();
  const records: SkillRecord[] = [];

  for (const item of entries) {
    if (!item.name) continue;
    const skillName = slugifySkillName(item.name);
    let rawMarkdown = item.skillMd ?? "";

    if (!rawMarkdown && item.skillMdUrl) {
      try {
        const mdResp = await fetch(item.skillMdUrl);
        if (mdResp.ok) rawMarkdown = await mdResp.text();
      } catch {
        // fallback to metadata
      }
    }

    const fallbackMd = `---\nname: ${skillName}\ndescription: ${item.description || "Registry skill"}\n---\n`;
    const parsed = parseSkillMarkdown(rawMarkdown || fallbackMd, skillName, source.name);
    const files = Array.isArray(item.files) && item.files.length > 0 ? item.files : ["SKILL.md"];
    const mergedTags = Array.from(
      new Set([
        ...parsed.tags,
        ...(Array.isArray(item.tags) ? item.tags.map((t) => t.toLowerCase()) : []),
        slugifySkillName(source.name)
      ])
    ).slice(0, 20);

    records.push({
      id: `registry:${slugifySkillName(source.name)}:${skillName}`,
      name: skillName,
      description: item.description?.trim() || parsed.frontmatter.description,
      sourceType: "registry",
      sourceRef: source.name,
      rawBaseUrl: item.rawBaseUrl,
      frontmatter: {
        ...parsed.frontmatter,
        name: skillName,
        ...(item.license ? { license: item.license } : {})
      },
      bodyExcerpt: parsed.bodyExcerpt,
      category: categorizeSkill({
        name: skillName,
        description: item.description?.trim() || parsed.frontmatter.description,
        tags: mergedTags,
        sourceRef: source.name,
        bodyExcerpt: parsed.bodyExcerpt
      }),
      tags: mergedTags,
      files,
      hasScripts: files.some((f) => f.startsWith("scripts/")),
      hasReferences: files.some((f) => f.startsWith("references/")),
      hasAssets: files.some((f) => f.startsWith("assets/")),
      installs: createEmptyInstalls(),
      syncStatus: "uninstalled",
      updatedAt: now
    });
  }

  return records;
}
