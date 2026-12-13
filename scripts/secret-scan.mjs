#!/usr/bin/env node
/**
 * Secret scanner for Git hooks and GitHub Actions CI.
 *
 * Detects hardcoded passwords (such as literal defaultPassword in seed files),
 * SMTP/DB credentials, provider API tokens, private keys, and eQSO packet captures.
 *
 * SECURITY: Never prints matched secret values or line snippets to stdout/stderr.
 *
 * Usage:
 *   node scripts/secret-scan.mjs                 # scan repository tracked/workspace files
 *   node scripts/secret-scan.mjs --staged        # scan only staged files (git diff --cached)
 *   node scripts/secret-scan.mjs --files a b     # scan explicit file paths
 *
 * Inline exception syntax (requires a non-empty reason in parentheses):
 *   // secret-scan:ignore (razón justificada)
 *   # secret-scan:ignore (razón justificada)
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const IGNORED_DIRS = new Set([
  ".git",
  "node_modules",
  "dist",
  "build",
  ".next",
  ".local",
  ".agents",
  "attached_assets",
  "generated-artifacts",
  "output",
]);

const IGNORED_FILES = new Set([
  "pnpm-lock.yaml",
  "package-lock.json",
  "yarn.lock",
]);

const BINARY_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".ico",
  ".pdf",
  ".woff",
  ".woff2",
  ".ttf",
  ".eot",
  ".wav",
  ".mp3",
  ".gsm",
  ".ogg",
  ".zip",
  ".tar",
  ".gz",
  ".exe",
  ".dll",
]);

const FORBIDDEN_CAPTURE_EXTENSIONS = new Set([".pcap", ".pcapng"]);

const PLACEHOLDER_VALUE_RE =
  /^(?:|null|undefined|true|false|changeme|change[_-]?me|replace[_-]?me|your[_-]?[a-z0-9_-]*|token-del-admin|cambia-esto[a-z0-9_-]*|pon-aqui[a-z0-9_-]*|token1-aqui(?:,token2-aqui)?|example|ejemplo|placeholder|dummy|fake|sample|test|secret|password|passwd|contrase[nñ]a|clave|\*{3,}|x{3,}|<[^>]+>|\$\{?[\w.-]+\}?|__[\w-]+__|%[\w.-]+%)$/i;

const TEST_ONLY_PASSWORD_RE =
  /^(?:secret\d*|test\d*|pass\d*|password\d*|clave\d*|dummy\d*|abc\d*|1234\d*|wrong|bad|invalid|old|new|ok|eqso|top_secret_smtp_pass)$/i;

const JUSTIFIED_IGNORE_RE = /(?:\/\/|#)\s*secret-scan:ignore\s*\([^)\s][^)]*\)/i;

const SENSITIVE_KEY_LITERAL_RE =
  /\b(?:defaultPassword|smtpPass|SMTP_PASS|EQSO_PASSWORD|EQSO_LAB_PASSWORD|SESSION_SECRET|RELAY_TOKENS|GH_PUSH_TOKEN|ADMIN_PASSWORD|DB_PASSWORD|DATABASE_PASSWORD)\b\s*[:=]\s*(?:(["'`])([^"'`\r\n]{4,})\1|([^\s"'`#,;)}]{4,}))/;

const GENERIC_PASSWORD_LITERAL_RE =
  /\b(?:password|passwd|apiKey|api_key|secretKey|secret_key|accessToken|access_token)\b\s*[:=]\s*(["'])([^"'\r\n]{6,})\1/i;

const PROVIDER_TOKEN_RULES = [
  {
    id: "github-token",
    description: "Posible token de GitHub literal",
    regex: /\b(?:ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|gho_[A-Za-z0-9]{20,}|ghu_[A-Za-z0-9]{20,}|ghs_[A-Za-z0-9]{20,})\b/,
  },
  {
    id: "openai-key",
    description: "Posible clave de API OpenAI literal",
    regex: /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}\b/,
  },
  {
    id: "aws-access-key",
    description: "Posible AWS Access Key ID literal",
    regex: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/,
  },
  {
    id: "slack-token",
    description: "Posible token de Slack literal",
    regex: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/,
  },
  {
    id: "private-key",
    description: "Cabecera de clave privada PEM detectada",
    regex: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----/,
  },
  {
    id: "db-url-with-password",
    description: "URL de base de datos con contraseña incrustada",
    regex: /\b(?:postgres|postgresql|mysql|mongodb(?:\+srv)?|redis):\/\/[^/\s:@]+:([^/\s@]+)@[^/\s]+/i,
  },
];

function isTestFile(filePath) {
  const normalized = filePath.replace(/\\/g, "/");
  return (
    /(?:^|\/)(?:test|tests|__tests__)\//.test(normalized) ||
    /\.(?:test|spec)\.[cm]?[jt]sx?$/.test(normalized)
  );
}

function isDocOrExampleFile(filePath) {
  const normalized = filePath.replace(/\\/g, "/").toLowerCase();
  return (
    normalized.endsWith(".md") ||
    normalized.endsWith(".example.json") ||
    normalized.endsWith(".example") ||
    normalized.includes("/docs/")
  );
}

function isPlaceholderValue(value, testFile) {
  const trimmed = value.trim();
  if (PLACEHOLDER_VALUE_RE.test(trimmed)) return true;
  if (trimmed.includes("${") || trimmed.startsWith("process.env.")) return true;
  if (testFile && TEST_ONLY_PASSWORD_RE.test(trimmed)) return true;
  return false;
}

/**
 * Scan a single file's text content.
 * Returns findings with ONLY { file, line, ruleId, description } — never the secret value.
 */
export function scanContent(filePath, content) {
  const findings = [];
  const ext = path.extname(filePath).toLowerCase();

  if (FORBIDDEN_CAPTURE_EXTENSIONS.has(ext)) {
    findings.push({
      file: filePath,
      line: 1,
      ruleId: "forbidden-pcap",
      description: "Archivo de captura de red (.pcap/.pcapng) puede contener contraseñas eQSO en claro",
    });
    return findings;
  }

  const testFile = isTestFile(filePath);
  const docOrExample = isDocOrExampleFile(filePath);
  const lines = content.split(/\r?\n/);

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const lineNumber = i + 1;

    if (JUSTIFIED_IGNORE_RE.test(line)) {
      continue;
    }

    // 1. High-confidence provider tokens, private keys, and DB URLs with embedded passwords
    for (const rule of PROVIDER_TOKEN_RULES) {
      const match = rule.regex.exec(line);
      if (!match) continue;
      if (rule.id === "db-url-with-password") {
        const embeddedPass = match[1] ?? "";
        if (isPlaceholderValue(embeddedPass, testFile) || docOrExample) {
          continue;
        }
      }
      findings.push({
        file: filePath,
        line: lineNumber,
        ruleId: rule.id,
        description: rule.description,
      });
    }

    // 2. Hardcoded sensitive key literals (quoted or unquoted, e.g. defaultPassword: "...", SMTP_PASS=...)
    const sensitiveMatch = SENSITIVE_KEY_LITERAL_RE.exec(line);
    if (sensitiveMatch) {
      const literalVal = (sensitiveMatch[2] ?? sensitiveMatch[3] ?? "").trim();
      const isQuoted = sensitiveMatch[2] !== undefined;
      // For unquoted values in TS/JS code, skip identifiers/expressions like variable names, calls, optional chaining, or keywords
      const looksLikeCodeExpr =
        !isQuoted &&
        (/^[a-zA-Z_$][\w$.?]*(\(|\[|$)/.test(literalVal) &&
          !/^(?:[A-Za-z0-9+/=_-]{16,}|(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d!@#$%^&*._-]{8,})$/.test(literalVal));
      if (!docOrExample && !looksLikeCodeExpr && !isPlaceholderValue(literalVal, testFile)) {
        findings.push({
          file: filePath,
          line: lineNumber,
          ruleId: "hardcoded-sensitive-literal",
          description: "Contraseña o secreto literal detectado en campo sensible",
        });
      }
    }

    // 3. Generic password/token literal assignments in non-doc, non-test source files
    if (!docOrExample && !testFile) {
      const genericMatch = GENERIC_PASSWORD_LITERAL_RE.exec(line);
      if (genericMatch) {
        const literalVal = genericMatch[2] ?? "";
        // Avoid double-reporting if rule 2 already matched on the same line
        const alreadyReported = findings.some(
          (f) => f.line === lineNumber && f.ruleId === "hardcoded-sensitive-literal",
        );
        if (!alreadyReported && !isPlaceholderValue(literalVal, false)) {
          // Ignore UI labels/messages containing spaces like password: "Introduce tu contraseña"
          const looksLikeUiSentence = /\s{1,}/.test(literalVal) && literalVal.split(/\s+/).length >= 3;
          if (!looksLikeUiSentence) {
            findings.push({
              file: filePath,
              line: lineNumber,
              ruleId: "hardcoded-password-literal",
              description: "Posible contraseña o clave literal en código fuente",
            });
          }
        }
      }
    }
  }

  return findings;
}

export function scanFile(filePath, rootDir = process.cwd()) {
  const relPath = path.relative(rootDir, path.resolve(rootDir, filePath)).replace(/\\/g, "/");
  const absPath = path.resolve(rootDir, filePath);
  const ext = path.extname(relPath).toLowerCase();

  if (FORBIDDEN_CAPTURE_EXTENSIONS.has(ext)) {
    return [
      {
        file: relPath,
        line: 1,
        ruleId: "forbidden-pcap",
        description: "Archivo de captura de red (.pcap/.pcapng) puede contener contraseñas eQSO en claro",
      },
    ];
  }

  if (BINARY_EXTENSIONS.has(ext) || IGNORED_FILES.has(path.basename(relPath))) {
    return [];
  }

  let stat;
  try {
    stat = fs.statSync(absPath);
  } catch {
    return [];
  }
  if (!stat.isFile() || stat.size > 1_048_576) {
    return [];
  }

  const buf = fs.readFileSync(absPath);
  // Skip binary files containing null bytes
  if (buf.includes(0)) return [];

  return scanContent(relPath, buf.toString("utf8"));
}

function collectWorkspaceFiles(rootDir) {
  const results = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (IGNORED_DIRS.has(entry.name)) continue;
        walk(path.join(dir, entry.name));
      } else if (entry.isFile()) {
        if (IGNORED_FILES.has(entry.name)) continue;
        const abs = path.join(dir, entry.name);
        results.push(path.relative(rootDir, abs).replace(/\\/g, "/"));
      }
    }
  }
  walk(rootDir);
  return results;
}

function collectTrackedFiles(rootDir) {
  try {
    const out = execFileSync("git", ["ls-files", "-z"], {
      cwd: rootDir,
      encoding: "utf8",
      maxBuffer: 16 * 1024 * 1024,
    });
    return out
      .split("\0")
      .map((line) => line.trim())
      .filter(Boolean);
  } catch {
    return collectWorkspaceFiles(rootDir);
  }
}

function collectStagedFiles(rootDir) {
  const out = execFileSync("git", ["diff", "--cached", "--name-only", "-z", "--diff-filter=ACMR"], {
    cwd: rootDir,
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  });
  return out
    .split("\0")
    .map((line) => line.trim())
    .filter(Boolean);
}

export function scanStagedFile(relPath, rootDir = process.cwd()) {
  const normalized = relPath.replace(/\\/g, "/");
  const ext = path.extname(normalized).toLowerCase();

  if (FORBIDDEN_CAPTURE_EXTENSIONS.has(ext)) {
    return [
      {
        file: normalized,
        line: 1,
        ruleId: "forbidden-pcap",
        description: "Archivo de captura de red (.pcap/.pcapng) puede contener contraseñas eQSO en claro",
      },
    ];
  }

  if (BINARY_EXTENSIONS.has(ext) || IGNORED_FILES.has(path.basename(normalized))) {
    return [];
  }

  let buf;
  try {
    buf = execFileSync("git", ["show", `:${normalized}`], {
      cwd: rootDir,
      maxBuffer: 2 * 1024 * 1024,
    });
  } catch {
    return [];
  }
  if (!buf || buf.length > 1_048_576 || buf.includes(0)) return [];
  return scanContent(normalized, buf.toString("utf8"));
}

/**
 * Format findings WITHOUT ever printing matched values or code snippets.
 */
export function formatFindingsReport(findings) {
  if (findings.length === 0) {
    return "Secret scan OK: no se detectaron secretos ni contraseñas literales.";
  }
  const lines = [
    `Secret scan FAILED: se detectaron ${findings.length} posible(s) secreto(s).`,
    "Los valores sensibles se omiten intencionadamente de la salida.",
    "",
  ];
  for (const f of findings) {
    lines.push(`  - ${f.file}:${f.line} [${f.ruleId}] ${f.description}`);
  }
  lines.push(
    "",
    "Si una línea es una excepción legítima, añade al final: // secret-scan:ignore (motivo)",
  );
  return lines.join("\n");
}

function main() {
  const args = process.argv.slice(2);
  const rootDir = process.cwd();
  let files = [];

  const stagedMode = args.includes("--staged");
  const explicitFilesMode = args.includes("--files");
  if (stagedMode) {
    files = collectStagedFiles(rootDir);
  } else {
    const filesIdx = args.indexOf("--files");
    if (filesIdx !== -1) {
      files = args.slice(filesIdx + 1);
    } else {
      files = collectTrackedFiles(rootDir);
    }
  }

  const allFindings = [];
  for (const file of files) {
    const firstSegment = file.replace(/\\/g, "/").split("/")[0];
    if (IGNORED_DIRS.has(firstSegment) && !explicitFilesMode) continue;
    allFindings.push(
      ...(stagedMode ? scanStagedFile(file, rootDir) : scanFile(file, rootDir)),
    );
  }

  const report = formatFindingsReport(allFindings);
  if (allFindings.length > 0) {
    console.error(report);
    process.exitCode = 1;
  } else {
    console.log(report);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main();
}
