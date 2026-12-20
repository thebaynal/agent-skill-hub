import MiniSearch from "minisearch";
import type { SearchOptions, SearchResult, SkillRecord } from "./types.js";

interface IndexedDoc {
  id: string;
  name: string;
  description: string;
  category: string;
  tagsText: string;
  sourceRef: string;
  bodyExcerpt: string;
}

export class SkillSearchIndex {
  private miniSearch: MiniSearch<IndexedDoc>;
  private readonly recordsById = new Map<string, SkillRecord>();

  constructor(records: SkillRecord[] = []) {
    this.miniSearch = createMiniSearchInstance();
    this.rebuild(records);
  }

  rebuild(records: SkillRecord[]): void {
    this.recordsById.clear();

    for (const record of records) {
      this.recordsById.set(record.id, record);
    }

    const docs: IndexedDoc[] = [];
    for (const record of this.recordsById.values()) {
      docs.push({
        id: record.id,
        name: record.name,
        description: record.description,
        category: record.category,
        tagsText: record.tags.join(" "),
        sourceRef: record.sourceRef,
        bodyExcerpt: record.bodyExcerpt
      });
    }

    // Build a fresh index instance so no stale internal IDs can ever collide
    const nextIndex = createMiniSearchInstance();
    nextIndex.addAll(docs);
    this.miniSearch = nextIndex;
  }

  getById(id: string): SkillRecord | undefined {
    return this.recordsById.get(id);
  }

  getAll(): SkillRecord[] {
    return Array.from(this.recordsById.values());
  }

  search(options: SearchOptions = {}): SearchResult[] {
    const query = (options.query ?? "").trim();
    const limit = Math.max(1, Math.min(options.limit ?? 50, 500));

    let candidates: SearchResult[];

    if (!query) {
      candidates = this.getAll()
        .sort((a, b) => {
          const rank = (s: SkillRecord): number => {
            if (s.syncStatus === "diverged") return 0;
            if (s.syncStatus === "synced" || s.syncStatus === "single-agent") return 1;
            if (s.sourceType === "git") return 2;
            return 3;
          };
          const diff = rank(a) - rank(b);
          return diff !== 0 ? diff : a.name.localeCompare(b.name);
        })
        .map((skill) => ({ skill, score: 1 }));
    } else {
      const hits = this.miniSearch.search(query);
      candidates = [];
      for (const hit of hits) {
        const skill = this.recordsById.get(String(hit.id));
        if (skill) {
          candidates.push({ skill, score: Number(hit.score.toFixed(3)) });
        }
      }
    }

    const filtered = candidates.filter(({ skill }) => matchesFilters(skill, options));
    return filtered.slice(0, limit);
  }
}

function createMiniSearchInstance(): MiniSearch<IndexedDoc> {
  return new MiniSearch<IndexedDoc>({
    fields: ["name", "tagsText", "category", "description", "sourceRef", "bodyExcerpt"],
    storeFields: ["id"],
    searchOptions: {
      boost: {
        name: 4,
        tagsText: 2.5,
        category: 2,
        description: 2,
        sourceRef: 1.5,
        bodyExcerpt: 1
      },
      prefix: true,
      fuzzy: 0.2
    }
  });
}

function matchesFilters(skill: SkillRecord, options: SearchOptions): boolean {
  if (options.source && options.source !== "all") {
    if (options.source === "remote") {
      if (skill.sourceType === "local") return false;
    } else if (skill.sourceType !== options.source) {
      return false;
    }
  }

  if (options.category && options.category !== "all") {
    if (skill.category !== options.category) return false;
  }

  if (options.installedOnly && skill.syncStatus === "uninstalled") {
    return false;
  }

  if (options.syncStatus && skill.syncStatus !== options.syncStatus) {
    return false;
  }

  if (options.agent) {
    const g = skill.installs.global[options.agent].installed;
    const w = skill.installs.workspace[options.agent].installed;
    if (!g && !w) return false;
  }

  return true;
}
