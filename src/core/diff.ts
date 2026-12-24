import fs from "node:fs/promises";
import { createTwoFilesPatch } from "diff";
import { assertRealSubpath, getTargetSkillsDir, validateSkillName } from "./agents.js";
import { listSkillFiles } from "./sources/local.js";
import type { AgentId, FileDiffEntry, RuntimeContext, SkillDiffResult, SkillScope } from "./types.js";

const MAX_TEXT_PREVIEW_BYTES = 128 * 1024;
const MAX_DIFF_FILE_BYTES = 2 * 1024 * 1024;

function isBinary(buf: Buffer): boolean {
  const len = Math.min(buf.length, 4096);
  for (let i = 0; i < len; i++) {
    if (buf[i] === 0) return true;
  }
  return false;
}

async function readIfExists(rootDir: string | null, relPath: string): Promise<Buffer | null> {
  if (!rootDir) return null;
  try {
    const safePath = await assertRealSubpath(rootDir, relPath);
    const st = await fs.lstat(safePath);
    if (st.isSymbolicLink() || !st.isFile() || st.size > MAX_DIFF_FILE_BYTES) {
      return null;
    }
    return await fs.readFile(safePath);
  } catch {
    return null;
  }
}

async function resolveSafeExistingSkillDir(skillsRoot: string, skillName: string): Promise<string | null> {
  try {
    const safeDir = await assertRealSubpath(skillsRoot, skillName);
    const st = await fs.lstat(safeDir);
    if (st.isSymbolicLink() || !st.isDirectory()) return null;
    return safeDir;
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return null;
    }
    throw err;
  }
}

export async function diffSkillAcrossAgents(
  ctx: RuntimeContext,
  skillName: string,
  fromAgent: AgentId,
  toAgent: AgentId,
  scope: SkillScope = "global"
): Promise<SkillDiffResult> {
  const safeName = validateSkillName(skillName);
  const leftDir = await resolveSafeExistingSkillDir(getTargetSkillsDir(fromAgent, scope, ctx), safeName);
  const rightDir = await resolveSafeExistingSkillDir(getTargetSkillsDir(toAgent, scope, ctx), safeName);

  const leftFiles = leftDir ? await listSkillFiles(leftDir) : [];
  const rightFiles = rightDir ? await listSkillFiles(rightDir) : [];

  if (leftFiles.length === 0 && rightFiles.length === 0) {
    throw new Error(`Skill "${safeName}" is not installed in either ${fromAgent} or ${toAgent} (${scope} scope).`);
  }

  const allFiles = Array.from(new Set([...leftFiles, ...rightFiles])).sort((a, b) => {
    if (a === "SKILL.md") return -1;
    if (b === "SKILL.md") return 1;
    return a.localeCompare(b);
  });

  const entries: FileDiffEntry[] = [];
  let identical = true;

  for (const rel of allFiles) {
    const leftBuf = await readIfExists(leftDir, rel);
    const rightBuf = await readIfExists(rightDir, rel);

    if (leftBuf && !rightBuf) {
      identical = false;
      const leftText = !isBinary(leftBuf) && leftBuf.length <= MAX_TEXT_PREVIEW_BYTES
        ? leftBuf.toString("utf-8").replace(/\r\n/g, "\n")
        : "[binary or large file]";
      entries.push({
        file: rel,
        status: "removed",
        leftContent: leftText,
        rightContent: "",
        patch: createTwoFilesPatch(`${fromAgent}/${rel}`, `${toAgent}/${rel}`, leftText, "", "", "")
      });
      continue;
    }

    if (!leftBuf && rightBuf) {
      identical = false;
      const rightText = !isBinary(rightBuf) && rightBuf.length <= MAX_TEXT_PREVIEW_BYTES
        ? rightBuf.toString("utf-8").replace(/\r\n/g, "\n")
        : "[binary or large file]";
      entries.push({
        file: rel,
        status: "added",
        leftContent: "",
        rightContent: rightText,
        patch: createTwoFilesPatch(`${fromAgent}/${rel}`, `${toAgent}/${rel}`, "", rightText, "", "")
      });
      continue;
    }

    if (leftBuf && rightBuf) {
      const binary = isBinary(leftBuf) || isBinary(rightBuf);
      if (binary) {
        const same = leftBuf.equals(rightBuf);
        if (!same) identical = false;
        entries.push({
          file: rel,
          status: same ? "unchanged" : "modified",
          patch: same ? undefined : `Binary files ${fromAgent}/${rel} and ${toAgent}/${rel} differ`
        });
        continue;
      }

      const leftText = leftBuf.toString("utf-8").replace(/\r\n/g, "\n");
      const rightText = rightBuf.toString("utf-8").replace(/\r\n/g, "\n");

      if (leftText === rightText) {
        entries.push({
          file: rel,
          status: "unchanged",
          leftContent: leftText.length <= MAX_TEXT_PREVIEW_BYTES ? leftText : undefined,
          rightContent: rightText.length <= MAX_TEXT_PREVIEW_BYTES ? rightText : undefined
        });
      } else {
        identical = false;
        entries.push({
          file: rel,
          status: "modified",
          leftContent: leftText.length <= MAX_TEXT_PREVIEW_BYTES ? leftText : undefined,
          rightContent: rightText.length <= MAX_TEXT_PREVIEW_BYTES ? rightText : undefined,
          patch: createTwoFilesPatch(`${fromAgent}/${rel}`, `${toAgent}/${rel}`, leftText, rightText, "", "")
        });
      }
    }
  }

  return {
    skillName: safeName,
    scope,
    fromAgent,
    toAgent,
    identical,
    files: entries
  };
}
