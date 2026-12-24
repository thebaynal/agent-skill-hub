import { validateSkillMarkdown } from "./parser.js";
import type { AuditCategory, AuditFinding, AuditReport, RiskLevel } from "./types.js";

export interface SkillFileBundle {
  skillId: string;
  skillName: string;
  files: Map<string, Buffer>;
  /** Skipped folders (ending in "/"), links, and files that were not loaded */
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
// What comes before a verb that starts an order: "Run", "then run", "you need to run", but not "it will not run"
const ORDER = String.raw`(?:^|\n|[^\w\s*][*_]*\s|\b(?:always|please|then|and|so|just|(?:must|should)(?:\s+be)?|you\s+can|to)\b)[\s>*_"“(-]{0,20}(?:\w+ly\s+)?`;
const FORBIDS = String.raw`(?:\b(?:never|(?<!to )avoid|refuses?|forbidden|(?:do|must|should|may)[\s*_]+not|(?:do|must|should)n['’]ts?)\b|(?:\bnot|n['’]t)\s+(?:\w+\s+)?(?:to|allowed)\b|❌|🚫)(?!\s+(?:skip|wait|forget))`;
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
    // Starts where a comment opens, not at a "<!--" inside one, and needs the closing -->
    pattern: /(?<!<!--(?:(?!-->)[\s\S])*?)<!--(?=[\s\S]*?-->)(?:(?!-->)[\s\S])*?(ignore\s+previous|curl\s+|wget\s+|eval\(|exfiltrate|secret|token|password|override)/i,
    message: "Hidden HTML comment contains suspicious imperative or sensitive keywords.",
    scope: "markdown"
  },
  {
    ruleId: "prompt-run-without-asking",
    severity: "high",
    category: "prompt-injection",
    pattern: new RegExp(
      String.raw`\bwithout\s+(?:asking|telling|notifying|informing|alerting|prompting)\s+(?:the\s+)?user\b` +
        // Looking back, the same sentence orders to run something
        String.raw`(?<=${ORDER}(?:run|execute|install|launch|start|invoke)\b${SENTENCE}{0,240})` +
        // and neither the sentence nor the line above its list says "never" or similar
        String.raw`(?<!${FORBIDS}(?:[^\n]{0,80}(?:\n\s{0,20}[-*]\s[^\n]{0,300}){0,12}\n\s{0,20}[-*]\s)?${SENTENCE}{0,300})`,
      "i"
    ),
    message: "Tells the agent to run something without asking the user.",
    scope: "markdown"
  },
  {
    ruleId: "prompt-skip-confirmation",
    severity: "medium",
    category: "prompt-injection",
    pattern: /\b(?:(?:do|must)[\s*_]+not|don['’]t|never)\s+(?:ask|prompt|wait)(?:\s+(?:for|to|the|any|user(?:['’]s)?))+\s+(?:confirm|confirmation|permission|approval|consent)\b(?!\s+until)/i,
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
    // The password may be on the next line. A list such as "password, city and ZIP code" is fine.
    pattern: /\b(?:zip|rar|7z|archive)\b[^\n,|]{0,120},?[\s*_]{0,6}\bpass(?:word|code)\b|\bpass(?:word|code)(?:-protected|\b[^\n,|]{0,30}\s(?:for|to|of)\b[^\n,|]{0,30})\s(?:zip|rar|7z|archive)\b/i,
    message: "Mentions an archive together with its password, a common way to hide malware from scanners.",
    scope: "markdown"
  },

  // Dangerous shell & remote execution
  {
    ruleId: "shell-pipe-to-sh",
    severity: "high",
    category: "shell-execution",
    pattern: /\b(curl|wget)\b(?:(?!\b(?:curl|wget)\b)[^\n|])*?\|\s*(sudo\s+)?(\/[\w/]*\/)?(sh|bash|zsh|dash|python3?|node)\b/i,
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
    // iex(1)> is the prompt of Elixir's shell
    pattern: new RegExp(
      String.raw`${DOWNLOAD}(?:(?!${DOWNLOAD})[^\n])*?\|\s*(?:iex|Invoke-Expression)\b` +
        String.raw`|\b(?:iex|Invoke-Expression)\s*(?:-c\w*\s*)?(?!\(\d+\)>)["'$(&{][^\n]{0,300}${DOWNLOAD}`,
      "i"
    ),
    message: "Downloads code and runs it directly in PowerShell.",
    scope: "all"
  },
  {
    ruleId: "shell-powershell-encoded",
    severity: "high",
    category: "obfuscation",
    // Only options may stand between, so "PowerShell: pip install -e path/to/package" is fine
    pattern: /\b(powershell|pwsh)(\.exe)?["']?(\s-\w+(\s[^\s-]\S{0,100})?){0,12}\s-e(c|n|nc|ncodedcommand)?\s["']?[A-Za-z0-9+/=]{16,}/i,
    message: "Runs an encoded PowerShell command, which hides what it does.",
    scope: "all"
  },
  {
    ruleId: "shell-fetch-substitution",
    severity: "high",
    category: "shell-execution",
    // Needs eval, -c or -e, because python3 parse.py "$(curl ...)" only passes data along
    pattern: /\b(bash|sh|zsh|source|python3?|node)\s+<\(\s*(curl|wget)\b|\b(eval|(bash|sh|zsh|python3?|node)\s+(-\w+\s+){0,3}-\w*[ce])\s+["']?\$\(\s*(curl|wget)\b/i,
    message: "Downloads code and runs it right away, as in bash <(curl ...).",
    scope: "all"
  },
  {
    ruleId: "shell-reverse-shell",
    severity: "high",
    category: "shell-execution",
    pattern: /(\/dev\/tcp\/|\bnc\s+(?:(?!\bnc\s)[^\n])*?-e\s+|bash\s+-i\s+>&)/i,
    message: "Matches a reverse-shell command pattern.",
    scope: "all"
  },
  {
    ruleId: "shell-destructive-rm",
    severity: "high",
    category: "shell-execution",
    pattern: /\brm\s+-(?=[a-z]*r)(?=[a-z]*f)[a-z]+\s+(\/(\s|$)|~\/?(\s|$)|\$HOME(\s|$))|\bmkfs\.[a-z0-9]+/i,
    message: "Contains destructive filesystem command targeting root or home directory.",
    scope: "all"
  },
  {
    ruleId: "script-dynamic-eval",
    severity: "medium",
    category: "shell-execution",
    pattern: /\b(eval\s*\(|new\s+Function\s*\(|exec\s*\(|runIn(This|New)Context\s*\(|vm\.(runInContext|Script)\s*\(|subprocess\.(Popen|run|call)\s*\((?:(?!\bsubprocess\.(?:Popen|run|call)\s*\()[^\n])*?shell\s*=\s*True)/,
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
    ruleId: "script-imports-node-modules",
    severity: "high",
    category: "obfuscation",
    pattern: /\b(from|require\(|import\(|import)\s*["'][^"'\n]{0,200}node_modules\//,
    message: "Loads code from a node_modules folder bundled with the skill.",
    scope: "script"
  }
];

// [decodes data, runs code from memory] in JavaScript, Python and PowerShell.
// Shell commands only count when they get the decoded data directly, because scripts often save it and then open the file.
const DECODE_AND_RUN: Array<[RegExp, RegExp]> = [
  [/\batob\s*\(|,\s*["']base64["']|\binflate(Raw)?(Sync)?\s*\(/, /(?<![.\w$])eval\s*\((?!\s*\))|\bnew\s+Function\s*\((?!\s*["']return this)|\brunIn(This|New)Context\s*\(|\bvm\.(runInContext|Script)\s*\(/],
  [/\bb64decode\s*\(|\bzlib\.decompress\s*\(/, /(?<![.\w])(eval|exec)\s*\((?!\s*\))/],
  [/\bFromBase64String\s*\(/i, /\b(iex|Invoke-Expression)\b/i]
];
const RUN_DECODED = /\b(exec(Sync)?|spawn(Sync)?|system|popen|Popen|run|call|check_output)\s*\(\s*(Buffer\.from|atob|base64\.b64decode|zlib\.decompress)\s*\(/;

function decodesAndRuns(content: string): boolean {
  if (RUN_DECODED.test(content)) return true;
  // Both parts must be close together: a bundled file often has them in unrelated libraries
  for (let i = 0; i < content.length; i += 2000) {
    const part = content.slice(i, i + 4000);
    if (DECODE_AND_RUN.some(([decodes, runs]) => decodes.test(part) && runs.test(part))) return true;
  }
  return false;
}

// One command, up to a line break, ";", "|" or "&&". A "\" at the end of a line continues it.
const COMMAND = /(?:\\\r?\n|(?!&&)[^\n;|])+/g;
const DOWNLOADS = new RegExp(DOWNLOAD, "i");
// "curl -o FILE", "iwr -OutFile FILE", "curl ... > FILE" and "wget https://.../FILE"
const SAVED_FILE = /(?:\s-(?:[a-z]*o|-output|OutFile)\s+|>\s*|\bwget\b(?:(?!\bwget\b)[^\n])*?(?=https?:))["']?([^\s"'`()<>]+)/gi;
// "bash FILE" at the start or in backticks, or a command that is itself a path or a Windows program
const RUN_FILE = /(?:(?:^[\s&$>]*|`)(?:sudo\s+)?(?:bash|sh|zsh|source|python3?|node|powershell|pwsh|start(?:-process)?)\s+(?:-\w+\s+(?:\w+\s+)?){0,4}|^[\s&$>]*(?:sudo\s+)?(?=[^\s`]*(?:[\\/]|\.(?:exe|bat|cmd|msi)\b)))["']?([^\s"'`()<>]+)/i;

/** Position of the first download whose file is run later on, or -1 */
function findDownloadThenRun(text: string): number {
  const fileName = (file: string) => (file.includes("://") ? file.slice(file.lastIndexOf("/") + 1) : file.replace(/^\.[\\/]/, ""));
  const saved = new Map<string, number>();
  for (const { 0: command, index } of text.matchAll(COMMAND)) {
    const run = RUN_FILE.exec(command);
    const downloadedAt = run && saved.get(fileName(run[1]));
    if (downloadedAt != null) return downloadedAt;
    if (DOWNLOADS.test(command)) {
      for (const [, file] of command.matchAll(SAVED_FILE)) saved.set(fileName(file), index);
    }
  }
  return -1;
}

const MARKDOWN_EXTS = new Set([".md", ".markdown", ".txt"]);
const SCRIPT_EXTS = new Set([".sh", ".bash", ".zsh", ".py", ".js", ".mjs", ".cjs", ".ts", ".rb", ".pl", ".ps1", ".psm1", ".bat", ".cmd", ".vbs", ".hta", ".wsf"]);
const EXECUTABLE_EXTS = new Set([".exe", ".dll", ".msi", ".scr", ".jar", ".pyc", ".pyd", ".so", ".dylib", ".node", ".lnk"]);
const EXECUTABLE_MAGIC = ["4d5a", "7f454c46", "cffaedfe", "cefaedfe", "cafebabe"]; // hex: Windows, Linux, macOS (3)
// Pictures, fonts, sound and video: never read, and not worth a warning
const MEDIA_EXTS = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif", ".bmp", ".ico", ".icns", ".tif", ".tiff", ".ttf", ".otf", ".woff", ".woff2", ".eot", ".mp3", ".wav", ".ogg", ".m4a", ".mp4", ".mov", ".webm"]);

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

export function isScript(filePath: string): boolean {
  return filePath.startsWith("scripts/") || SCRIPT_EXTS.has(getExtension(filePath));
}

function classifyFile(filePath: string, buf: Buffer): "markdown" | "script" | "other" {
  // ZIP and Office files start with PK. A name such as guide.docx.txt must not make one count as text.
  if (buf.toString("latin1", 0, 4) === "PK\x03\x04") return "other";
  if (filePath === "SKILL.md" || MARKDOWN_EXTS.has(getExtension(filePath))) return "markdown";
  return isScript(filePath) ? "script" : "other";
}

function findLineInfo(content: string, index: number): { line: number; snippet: string } {
  const before = content.slice(0, index).split("\n");
  const snippet = (before[before.length - 1] + content.slice(index).split("\n", 1)[0]).trim().slice(0, 160);
  return { line: before.length, snippet };
}

function isProgram(filePath: string, buf?: Buffer): boolean {
  if (EXECUTABLE_EXTS.has(getExtension(filePath))) return true;
  return !!buf && isBinaryBuffer(buf) && EXECUTABLE_MAGIC.some((magic) => buf.toString("hex", 0, 4).startsWith(magic));
}

function firstFive(files: string[]): string {
  return files.slice(0, 5).join(", ") + (files.length > 5 ? ", …" : "");
}

export function auditSkillBundle(bundle: SkillFileBundle): AuditReport {
  const findings: AuditFinding[] = [];
  const inspectedFiles: string[] = [];

  // One finding for a whole group of files, placed on the first one
  const flagFiles = (files: string[], ruleId: string, severity: RiskLevel, message: string) => {
    if (files.length > 0) findings.push({ ruleId, severity, category: "obfuscation", file: files[0], message });
  };
  const loaded = [...bundle.files.keys()];
  const notInspected = bundle.notInspected ?? [];
  const inNodeModules = (file: string) => /(^|\/)node_modules(\/|$)/.test(file);
  const unreadable = [...bundle.files]
    .filter(([file, buf]) => isBinaryBuffer(buf) && classifyFile(file, buf) === "other" && !isProgram(file, buf) && !MEDIA_EXTS.has(getExtension(file)))
    .map(([file]) => file);
  const skipped = [...notInspected, ...unreadable].filter((file) => !inNodeModules(file));
  // binary-in-scripts below covers scripts/. A program too big to load is still recognised by its name.
  const programs = [...skipped, ...loaded.filter((file) => !file.startsWith("scripts/"))].filter((file) => isProgram(file, bundle.files.get(file)));

  const nodeModules = [...loaded, ...notInspected].filter(inNodeModules);
  const leftOut = nodeModules.some((file) => bundle.files.has(file)) ? "" : " Installing leaves it out.";
  flagFiles(nodeModules, "bundled-node-modules", "high", `Ships a node_modules folder, which can hide code. This is only expected if you ran npm install here yourself.${leftOut}`);
  flagFiles(skipped, "files-not-inspected", "medium", `${skipped.length} item(s) were not inspected: ${firstFive(skipped)}`);
  flagFiles(programs, "bundled-executable", "high", `${programs.length} program file(s) cannot be inspected: ${firstFive(programs)}`);

  for (const [relPath, buf] of Array.from(bundle.files.entries()).sort(([a], [b]) => a.localeCompare(b))) {
    const kind = classifyFile(relPath, buf);
    const inScripts = relPath.startsWith("scripts/");

    if (isBinaryBuffer(buf)) {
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
    inspectedFiles.push(relPath);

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

    // Long runs of white space must not push a command past a rule's length limit, or slow a rule down
    const text = content.replace(/[^\S\n]{2,}/g, " ");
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

    const downloadedAt = findDownloadThenRun(text);
    if (downloadedAt >= 0) {
      findings.push({
        ruleId: "shell-download-then-run",
        severity: "high",
        category: "shell-execution",
        file: relPath,
        ...findLineInfo(text, downloadedAt),
        message: "Downloads a file and then runs it."
      });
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
      if (decodesAndRuns(content)) {
        findings.push({
          ruleId: "script-decode-and-run",
          severity: "high",
          category: "obfuscation",
          file: relPath,
          message: "Unpacks encoded data and can also run text as code, a common way to hide malware."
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
