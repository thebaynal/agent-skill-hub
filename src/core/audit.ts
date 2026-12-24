import { validateSkillMarkdown } from "./parser.js";
import type { AuditCategory, AuditFinding, AuditReport, RiskLevel } from "./types.js";

export interface SkillFileBundle {
  skillId: string;
  skillName: string;
  files: Map<string, Buffer>;
}

interface PatternRule {
  ruleId: string;
  severity: RiskLevel;
  category: AuditCategory;
  pattern: RegExp;
  message: string;
  scope: "all" | "markdown" | "script";
}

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
    ruleId: "unicode-invisible-bidi",
    severity: "high",
    category: "obfuscation",
    // U+200D is allowed between two emoji, where it joins them into one
    pattern: /[\u200B\u200C\u200E\u200F\u202A-\u202E\u2060\u2066-\u2069]|(?<![\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\uFE0F])\u200D|\u200D(?!\p{Extended_Pictographic})/u,
    message: "Contains invisible zero-width or bidirectional Unicode control characters.",
    scope: "all"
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
  }
];

const MARKDOWN_EXTS = new Set([".md", ".markdown", ".txt"]);
const SCRIPT_EXTS = new Set([".sh", ".bash", ".zsh", ".py", ".js", ".mjs", ".cjs", ".ts", ".rb", ".pl", ".ps1"]);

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

export function auditSkillBundle(bundle: SkillFileBundle): AuditReport {
  const findings: AuditFinding[] = [];
  const inspectedFiles: string[] = [];

  for (const [relPath, buf] of Array.from(bundle.files.entries()).sort(([a], [b]) => a.localeCompare(b))) {
    inspectedFiles.push(relPath);
    const kind = classifyFile(relPath);

    if (isBinaryBuffer(buf)) {
      if (relPath.startsWith("scripts/")) {
        findings.push({
          ruleId: "binary-in-scripts",
          severity: "high",
          category: "obfuscation",
          file: relPath,
          message: "Opaque binary file detected inside scripts/ directory; cannot be statically audited."
        });
      }
      continue;
    }

    const content = buf.toString("utf-8");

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

    for (const rule of RULES) {
      if (rule.scope === "markdown" && kind !== "markdown") continue;
      if (rule.scope === "script" && kind !== "script") continue;

      const match = rule.pattern.exec(content);
      if (match) {
        const info = findLineInfo(content, match.index);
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
      ? `Clean: inspected ${inspectedFiles.length} file(s) with no security or trust findings.`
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
