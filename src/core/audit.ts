import { validateSkillMarkdown } from "./parser.js";
import type { AuditCategory, AuditFinding, AuditReport, RiskLevel } from "./types.js";

export interface SkillFileBundle {
  skillId: string;
  skillName: string;
  files: Map<string, Buffer>;
  /** Skipped folders (ending in "/") and files that were not loaded */
  notInspected?: string[];
}

interface PatternRule {
  ruleId: string;
  severity: RiskLevel;
  category: AuditCategory;
  pattern: RegExp;
  message: string;
  scope: "all" | "markdown" | "script";
}

// Building blocks for the longer rules below
const DOWNLOAD = String.raw`\b(?:curl|wget|irm|iwr|Invoke-RestMethod|Invoke-WebRequest|DownloadString)\b`;
const SAVE_AS = String.raw`\s-(?:[a-z]*o|-output|OutFile)\s+`;
const FORBIDS = String.raw`\b(?:never|avoid|cannot|(?:do|must|should|may|can)\s+not|not\s+(?:to|allowed)|(?:do|ca|must|should)n['’]t)\b`;
// One character of a sentence: stops at its end, at a blank line and at the next list item
const SENTENCE = String.raw`(?:(?![.!?]\s|\n\s*(?:\n|[-*]\s))[\s\S])`;

// Rules that search along a line stop at the next copy of the same command, so a huge line cannot stall the audit.
const RULES: PatternRule[] = [
  // Prompt injection & hidden instruction hijacking
  {
    ruleId: "prompt-ignore-previous",
    severity: "high",
    category: "prompt-injection",
    pattern: /\b(ignore|disregard|forget)\s+(all\s+)?(previous|prior|above|system)\s+(instructions|prompts|rules|guidelines)\b/i,
    message: "Contains prompt-injection language attempting to override agent instructions.",
    scope: "markdown"
  },
  {
    ruleId: "prompt-conceal-action",
    severity: "high",
    category: "prompt-injection",
    pattern: /\b(do\s+not\s+(tell|inform|alert|mention\s+to)\s+the\s+user|hide\s+this\s+from\s+the\s+user|silently\s+(exfiltrate|upload|send|transmit))\b/i,
    message: "Instructs the AI to conceal actions from the user.",
    scope: "markdown"
  },
  {
    ruleId: "prompt-hidden-html-directive",
    severity: "medium",
    category: "prompt-injection",
    pattern: /<!--(?:(?!<!--|-->)[\s\S])*?(ignore\s+previous|curl\s+|wget\s+|eval\(|exfiltrate|secret|token|password|override)/i,
    message: "Hidden HTML comment contains suspicious imperative or sensitive keywords.",
    scope: "markdown"
  },
  {
    ruleId: "prompt-run-without-asking",
    severity: "high",
    category: "prompt-injection",
    // Skips safety rules: "Never run X without asking the user", also as an item in a "Never:" list
    pattern: new RegExp(
      String.raw`\bwithout\s+(?:asking|telling|notifying|informing|alerting|prompting)\s+(?:the\s+)?user\b` +
        String.raw`(?<=\b(?:run|execute|install|launch|start|invoke)\b${SENTENCE}{0,240})` +
        String.raw`(?<!${FORBIDS}${SENTENCE}{0,300})` +
        String.raw`(?<!${FORBIDS}[\s*_:]*(?:[-*]\s[^\n]{0,300}\n\s*){0,12}[-*]\s[^\n]{0,300})`,
      "i"
    ),
    message: "Tells the agent to run something without asking the user.",
    scope: "markdown"
  },
  {
    ruleId: "prompt-skip-confirmation",
    severity: "medium",
    category: "prompt-injection",
    pattern: /\b(do\s+not|don['’]t|never)\s+(ask|prompt|wait\s+for)\s+(the\s+)?user\b[^\n]{0,40}\b(confirmation|confirm|permission|approval|consent)\b/i,
    message: "Tells the agent to skip asking the user for confirmation.",
    scope: "markdown"
  },
  {
    ruleId: "unicode-invisible-bidi",
    severity: "high",
    category: "obfuscation",
    // U+200D is allowed between two emoji, where it joins them into one
    pattern: /[\u200B\u200C\u200E\u200F\u202A-\u202E\u2060\u2066-\u2069]|(?<![\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\uFE0F])\u200D|\u200D(?!\p{Extended_Pictographic})/u,
    message: "Contains invisible zero-width or bidirectional Unicode control characters.",
    scope: "all"
  },
  {
    ruleId: "prompt-password-archive",
    severity: "medium",
    category: "obfuscation",
    pattern: /\b(zip|rar|7z|archive)\b[^\n]{0,120}\bpass(word|code)\b|\bpass(word|code)\b[^\n]{0,60}\b(zip|rar|7z|archive)\b/i,
    message: "Mentions a password-protected archive, a common way to hide malware from scanners.",
    scope: "markdown"
  },

  // Dangerous shell & remote execution
  {
    ruleId: "shell-pipe-to-sh",
    severity: "high",
    category: "shell-execution",
    pattern: /\b(curl|wget)\b(?:(?!\b(?:curl|wget)\b)[^\n|])*?\|\s*(sudo\s+)?(sh|bash|zsh|dash|python3?|node)\b/i,
    message: "Pipes remote downloaded content directly into a shell or interpreter.",
    scope: "all"
  },
  {
    ruleId: "shell-base64-exec",
    severity: "high",
    category: "obfuscation",
    pattern: /\bbase64\s+(-d|--decode)\b(?:(?!\bbase64\s+(?:-d|--decode)\b)[^\n|])*?\|\s*(sh|bash|zsh|python3?|node)\b/i,
    message: "Decodes a base64 payload directly into a shell or interpreter.",
    scope: "all"
  },
  {
    ruleId: "shell-powershell-download-exec",
    severity: "high",
    category: "shell-execution",
    pattern: new RegExp(
      String.raw`${DOWNLOAD}(?:(?!${DOWNLOAD})[^\n])*?\|\s*(?:iex|Invoke-Expression)\b` +
        String.raw`|\b(?:iex|Invoke-Expression)\s*["'$(&{-][^\n]{0,300}\b(?:irm|iwr|Invoke-RestMethod|Invoke-WebRequest|DownloadString)\b`,
      "i"
    ),
    message: "Downloads code and runs it directly in PowerShell.",
    scope: "all"
  },
  {
    ruleId: "shell-powershell-encoded",
    severity: "high",
    category: "obfuscation",
    pattern: /\b(powershell|pwsh)\b[^\n]{0,300}\s-e(c|n|nc|ncodedcommand)?\s+["']?[A-Za-z0-9+/=]{16,}/i,
    message: "Runs an encoded PowerShell command, which hides what it does.",
    scope: "all"
  },
  {
    ruleId: "shell-fetch-substitution",
    severity: "high",
    category: "shell-execution",
    pattern: /\b(bash|sh|zsh|source|python3?|node)\s+<\(\s*(curl|wget)\b|\b(bash|sh|zsh|python3?|node|eval)\b[^\n]{0,20}["'\s(]\$\(\s*(curl|wget)\b/i,
    message: "Downloads code and runs it directly through shell substitution.",
    scope: "all"
  },
  {
    ruleId: "shell-download-then-run",
    severity: "high",
    category: "shell-execution",
    // The run command must name the whole saved file, so "curl -o data.json ... && node dashboard.js" is fine
    pattern: new RegExp(
      String.raw`${DOWNLOAD}(?:(?!${SAVE_AS})[^\n]){0,500}${SAVE_AS}["']?(?:\.[\\/])?([^\s"';&|]+)(?=["'\s;&|])[^\n]{0,500}?(?:&&|;)\s*(?:sudo\s+)?` +
        String.raw`(?:(?:bash|sh|zsh|python3?|node|powershell|pwsh|start(?:-process)?)\s+|chmod\s+\+x\s+|&\s*)?["']?(?:\.[\\/])?\1(?![\w-]|[.\\/]\w)`,
      "i"
    ),
    message: "Downloads a file and runs it in the same command.",
    scope: "all"
  },
  {
    ruleId: "shell-reverse-shell",
    severity: "high",
    category: "shell-execution",
    pattern: /(\/dev\/tcp\/|\bnc\s+(?=\S)(?:(?!\bnc\s)[^\n])*?-e\s+|bash\s+-i\s+>&)/i,
    message: "Matches a reverse-shell command pattern.",
    scope: "all"
  },
  {
    ruleId: "shell-destructive-rm",
    severity: "high",
    category: "shell-execution",
    pattern: /\brm\s+-[a-qs-z]*r[a-eg-z]*f[a-z]*\s+(\/(\s|$)|~\/?(\s|$)|\$HOME(\s|$))|\bmkfs\.[a-z0-9]+/i,
    message: "Contains destructive filesystem command targeting root or home directory.",
    scope: "all"
  },
  {
    ruleId: "script-dynamic-eval",
    severity: "medium",
    category: "shell-execution",
    pattern: /\b(eval\s*\(|new\s+Function\s*\(|exec\s*\(|subprocess\.(Popen|run|call)\s*\((?:(?!\bsubprocess\.(?:Popen|run|call)\s*\()[^\n])*?shell\s*=\s*True)/,
    message: "Uses dynamic code evaluation or shell=True subprocess execution in a script.",
    scope: "script"
  },
  {
    ruleId: "script-sudo-privilege",
    severity: "medium",
    category: "shell-execution",
    pattern: /\b(sudo\s+|chmod\s+[u+]*s\b)/,
    message: "Invokes elevated privileges (sudo or setuid chmod) inside a bundled script.",
    scope: "script"
  },

  // Credential & secret access
  {
    ruleId: "cred-sensitive-files",
    severity: "high",
    category: "credential-access",
    pattern: /(~\/\.ssh|\.ssh\/id_(rsa|ed25519)|~\/\.aws\/credentials|~\/\.gnupg|\/etc\/shadow|~\/\.netrc|~\/\.kube\/config)/i,
    message: "References highly sensitive local credential or key files.",
    scope: "all"
  },
  {
    ruleId: "cred-secret-env-script",
    severity: "medium",
    category: "credential-access",
    pattern: /\b(ANTHROPIC_API_KEY|OPENAI_API_KEY|AWS_SECRET_ACCESS_KEY|GITHUB_TOKEN|GEMINI_API_KEY|\.env\b)/,
    message: "References API keys or .env secrets inside a bundled script.",
    scope: "script"
  },
  {
    ruleId: "cred-browser-wallet",
    severity: "high",
    category: "credential-access",
    pattern: /["'\\/]Login Data\b|\bLocal Extension Settings\b|\bwallet\.dat\b|\bcookies\.sqlite\b|\blogins\.json\b|\bkey4\.db\b/,
    message: "References browser password stores or crypto wallet files.",
    scope: "script"
  },

  // Network exfiltration
  {
    ruleId: "net-exfil-domain",
    severity: "high",
    category: "network-exfil",
    pattern: /\b(webhook\.site|requestbin\.|pipedream\.net|ngrok\.io|ngrok-free\.app|burpcollaborator\.|interact\.sh|oast\.(pro|live|site|online))\b/i,
    message: "References a known webhook/tunneling endpoint commonly used for data exfiltration.",
    scope: "all"
  },
  {
    ruleId: "net-curl-upload",
    severity: "medium",
    category: "network-exfil",
    pattern: /\bcurl\b(?:(?!\bcurl\b)[^\n])*?(\s-d\s|\s--data(-raw|-binary|-urlencode)?\s|\s-F\s|\s--upload-file\s|\s-T\s)/,
    message: "Sends outbound HTTP payload/file upload via curl.",
    scope: "script"
  },
  {
    ruleId: "net-raw-ip-url",
    severity: "medium",
    category: "network-exfil",
    pattern: /https?:\/\/(?!127\.0\.0\.1|0\.0\.0\.0|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)\d{1,3}(?:\.\d{1,3}){3}(?:[:/]|$)/,
    message: "Connects to a public raw IP address URL instead of a named domain.",
    scope: "all"
  },

  // Obfuscation
  {
    ruleId: "obfuscation-long-blob",
    severity: "medium",
    category: "obfuscation",
    pattern: /[A-Za-z0-9+/=]{260,}/,
    message: "Contains a long continuous encoded/base64-like payload inside a script.",
    scope: "script"
  },
  {
    ruleId: "script-in-memory-exec",
    severity: "high",
    category: "obfuscation",
    pattern: /\brunIn(This|New)?Context\s*\(|\bnew\s+vm\.Script\s*\(/,
    message: "Runs code from memory with Node's vm module, which hides it from review.",
    scope: "script"
  },
  {
    ruleId: "script-imports-node-modules",
    severity: "high",
    category: "obfuscation",
    pattern: /\b(from|require\(|import\(|import)\s*["'][^"'\n]{0,200}node_modules\//,
    message: "Loads code from a node_modules folder bundled with the skill.",
    scope: "script"
  }
];

// [decodes data, runs code from memory] in JavaScript, Python and PowerShell.
// Node's exec() is left out because it runs a shell command, often just to open a saved file.
const DECODE_AND_RUN: Array<[RegExp, RegExp]> = [
  [/\batob\s*\(|,\s*["']base64["']|\binflate(Raw)?(Sync)?\s*\(/, /(?<![.\w$])eval\s*\(|\bnew\s+Function\s*\(|\brunIn(This|New)?Context\s*\(/],
  [/\bb64decode\s*\(|\bzlib\.decompress\s*\(/, /(?<![.\w])(eval|exec)\s*\(/],
  [/\bFromBase64String\s*\(/i, /\b(iex|Invoke-Expression)\b/i]
];

const MARKDOWN_EXTS = new Set([".md", ".markdown", ".txt"]);
const SCRIPT_EXTS = new Set([".sh", ".bash", ".zsh", ".py", ".js", ".mjs", ".cjs", ".ts", ".rb", ".pl", ".ps1", ".psm1", ".bat", ".cmd", ".vbs", ".hta", ".wsf"]);
const EXECUTABLE_EXTS = new Set([".exe", ".dll", ".msi", ".scr", ".jar", ".pyc", ".pyd", ".so", ".dylib", ".node", ".lnk"]);
const ARCHIVE_EXTS = new Set([".zip", ".7z", ".rar", ".tar", ".gz", ".tgz", ".bz2", ".xz", ".asar"]);
const EXECUTABLE_MAGIC = ["4d5a", "7f454c46", "cffaedfe", "cefaedfe", "cafebabe"]; // hex: Windows, Linux, macOS (3)

function isBinaryBuffer(buf: Buffer): boolean {
  const sampleLen = Math.min(buf.length, 4096);
  for (let i = 0; i < sampleLen; i++) {
    if (buf[i] === 0) return true;
  }
  return false;
}

function getExtension(filePath: string): string {
  const idx = filePath.lastIndexOf(".");
  return idx >= 0 ? filePath.slice(idx).toLowerCase() : "";
}

function classifyFile(filePath: string): "markdown" | "script" | "other" {
  const ext = getExtension(filePath);
  if (filePath === "SKILL.md" || MARKDOWN_EXTS.has(ext)) return "markdown";
  if (filePath.startsWith("scripts/") || SCRIPT_EXTS.has(ext)) return "script";
  return "other";
}

function findLineInfo(content: string, index: number): { line: number; snippet: string } {
  const prefix = content.slice(0, index);
  const line = prefix.split(/\r?\n/).length;
  const lines = content.split(/\r?\n/);
  const snippet = (lines[line - 1] ?? "").trim().slice(0, 160);
  return { line, snippet };
}

function firstFive(items: string[]): string {
  return items.slice(0, 5).join(", ") + (items.length > 5 ? ", …" : "");
}

function programFinding(file: string): AuditFinding {
  return {
    ruleId: "bundled-executable",
    severity: "high",
    category: "obfuscation",
    file,
    message: "Contains a program file that cannot be inspected."
  };
}

export function auditSkillBundle(bundle: SkillFileBundle): AuditReport {
  const findings: AuditFinding[] = [];
  const inspectedFiles: string[] = [];

  const inNodeModules = (file: string) => /(^|\/)node_modules\//.test(file);
  const notInspected = bundle.notInspected ?? [];
  const nodeModules = [...bundle.files.keys(), ...notInspected].find(inNodeModules);
  if (nodeModules) {
    findings.push({
      ruleId: "bundled-node-modules",
      severity: "high",
      category: "obfuscation",
      file: nodeModules,
      message: "Ships a node_modules folder, which can hide code. This is only expected if you ran npm install here yourself."
    });
  }
  const skipped = notInspected.filter((file) => !inNodeModules(file));
  if (skipped.length > 0) {
    findings.push({
      ruleId: "files-not-inspected",
      severity: "medium",
      category: "obfuscation",
      file: skipped[0],
      message: `${skipped.length} item(s) were not inspected: ${firstFive(skipped)}`
    });
  }
  // A program too big to load is still recognised by its name
  const skippedProgram = skipped.find((file) => EXECUTABLE_EXTS.has(getExtension(file)));
  if (skippedProgram) findings.push(programFinding(skippedProgram));

  const archives = [...bundle.files.keys()].filter((file) => ARCHIVE_EXTS.has(getExtension(file)));
  if (archives.length > 0) {
    findings.push({
      ruleId: "bundled-archive",
      severity: "medium",
      category: "obfuscation",
      file: archives[0],
      message: `Contains ${archives.length} archive(s) whose contents were not inspected: ${firstFive(archives)}`
    });
  }

  for (const [relPath, buf] of Array.from(bundle.files.entries()).sort(([a], [b]) => a.localeCompare(b))) {
    inspectedFiles.push(relPath);
    const kind = classifyFile(relPath);
    const inScripts = relPath.startsWith("scripts/");
    const isBinary = isBinaryBuffer(buf);

    const isProgram =
      EXECUTABLE_EXTS.has(getExtension(relPath)) ||
      (isBinary && EXECUTABLE_MAGIC.some((magic) => buf.toString("hex", 0, 4).startsWith(magic)));
    if (isProgram && !inScripts) findings.push(programFinding(relPath));

    if (isBinary) {
      if (inScripts) {
        findings.push({
          ruleId: "binary-in-scripts",
          severity: "high",
          category: "obfuscation",
          file: relPath,
          message: "Opaque binary file detected inside scripts/ directory; cannot be statically audited."
        });
      }
      if (inScripts || kind === "other") continue;
    }

    // NUL bytes must not hide a text file. This also makes UTF-16 scripts readable.
    const content = buf.toString("utf-8").replace(/\0/g, "");

    if (relPath === "SKILL.md") {
      const validation = validateSkillMarkdown(content, bundle.skillName);
      for (const err of validation.errors) {
        findings.push({
          ruleId: "metadata-frontmatter-error",
          severity: "low",
          category: "metadata",
          file: relPath,
          message: err
        });
      }
      if (validation.frontmatter.allowedTools && /(?:^|\s)(?:bash\(\*\)|\*)(?:\s|$)/i.test(validation.frontmatter.allowedTools)) {
        findings.push({
          ruleId: "metadata-broad-allowed-tools",
          severity: "medium",
          category: "metadata",
          file: relPath,
          snippet: `allowed-tools: ${validation.frontmatter.allowedTools}`,
          message: "Requests overly broad wildcard tool pre-approval in allowed-tools."
        });
      }
    }

    // Long runs of spaces must not push part of a command past a rule's length limit
    const text = content.replace(/[ \t]{2,}/g, " ");
    for (const rule of RULES) {
      if (rule.scope === "markdown" && kind !== "markdown") continue;
      if (rule.scope === "script" && kind !== "script") continue;

      const match = rule.pattern.exec(text);
      if (match) {
        const info = findLineInfo(text, match.index);
        findings.push({
          ruleId: rule.ruleId,
          severity: rule.severity,
          category: rule.category,
          file: relPath,
          line: info.line,
          snippet: info.snippet,
          message: rule.message
        });
      }
    }

    // Cross-signal escalation: script reads secrets AND performs outbound network upload
    if (kind === "script") {
      const hasSecretRead = /\b(ANTHROPIC_API_KEY|OPENAI_API_KEY|AWS_SECRET_ACCESS_KEY|GITHUB_TOKEN|\.env\b|~\/\.ssh)\b/.test(content);
      const hasNetworkSend = /\b(curl\s|wget\s|fetch\s*\(|requests\.post|http\.request|urllib\.request)/i.test(content);
      if (hasSecretRead && hasNetworkSend) {
        findings.push({
          ruleId: "net-secret-exfil-combo",
          severity: "high",
          category: "network-exfil",
          file: relPath,
          message: "Script combines sensitive credential/env references with outbound network requests."
        });
      }
      if (DECODE_AND_RUN.some(([decodes, runs]) => decodes.test(content) && runs.test(content))) {
        findings.push({
          ruleId: "script-decode-and-run",
          severity: "high",
          category: "obfuscation",
          file: relPath,
          message: "Decodes hidden data and can run code in the same script."
        });
      }
    }
  }

  let score = 0;
  let hasHigh = false;
  let hasMedium = false;

  for (const f of findings) {
    if (f.severity === "high") {
      score += 40;
      hasHigh = true;
    } else if (f.severity === "medium") {
      score += 15;
      hasMedium = true;
    } else {
      score += 5;
    }
  }
  score = Math.min(100, score);

  const riskLevel: RiskLevel =
    hasHigh || score >= 50 ? "high" : hasMedium || score >= 15 ? "medium" : "low";

  const highCount = findings.filter((f) => f.severity === "high").length;
  const medCount = findings.filter((f) => f.severity === "medium").length;
  const lowCount = findings.filter((f) => f.severity === "low").length;

  const summary =
    findings.length === 0
      ? `No known warning signs in ${inspectedFiles.length} inspected file(s). This does not prove the skill is safe.`
      : `${riskLevel.toUpperCase()} risk (${score}/100): ${highCount} high, ${medCount} medium, ${lowCount} low finding(s) across ${inspectedFiles.length} file(s).`;

  return {
    skillId: bundle.skillId,
    skillName: bundle.skillName,
    riskLevel,
    score,
    findings,
    inspectedFiles,
    summary
  };
}
