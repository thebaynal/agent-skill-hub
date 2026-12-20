import fs from "node:fs/promises";
import path from "node:path";
import { createTwoFilesPatch } from "diff";
import { getTargetSkillsDir, validateSkillName } from "./agents.js";
import { listSkillFiles } from "./sources/local.js";
import type { AgentId, FileDiffEntry, RuntimeContext, SkillDiffResult, SkillScope } from "./types.js";

const MAX_TEXT_PREVIEW_BYTES = 128 * 1024;

function isBinary(buf: Buffer): boolean {
  const len = Math.min(buf.length, 4096);
  for (let i = 0; i < len; i++) {
    if (buf[i] === 0) return true;
  }
  return false;
}

async function readIfExists(filePath: string): Promise<Buffer | null> {
  try {
    return await fs.readFile(filePath);
  } catch {
    return null;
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
  const leftDir = path.join(getTargetSkillsDir(fromAgent, scope, ctx), safeName);
  const rightDir = path.join(getTargetSkillsDir(toAgent, scope, ctx), safeName);

  const leftFiles = await listSkillFiles(leftDir);
  const rightFiles = await listSkillFiles(rightDir);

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
    const leftBuf = await readIfExists(path.join(leftDir, rel));
    const rightBuf = await readIfExists(path.join(rightDir, rel));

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
