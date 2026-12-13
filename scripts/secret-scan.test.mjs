import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { formatFindingsReport, scanContent, scanFile } from "./secret-scan.mjs";

test("detects literal defaultPassword like the historical seedServers.ts incident without printing the secret", () => {
  const fakePassword = "AsorapaFakeSeed98765";
  const fixture = `
const DEFAULT_SERVERS = [
  {
    label: "Servidor Remoto",
    host: "193.152.83.229",
    defaultPassword: "${fakePassword}",
  },
];
`;
  const findings = scanContent("artifacts/api-server/src/lib/seedServers.ts", fixture);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].ruleId, "hardcoded-sensitive-literal");
  assert.equal(findings[0].line, 6);

  const report = formatFindingsReport(findings);
  assert.equal(report.includes(fakePassword), false, "CI report must never print the secret value");
  assert.match(report, /seedServers\.ts:6/);
});

test("detects provider tokens, private keys, DB URLs with passwords, and pcap captures without leaking values", () => {
  const fakeGhToken = ["ghp", "1234567890abcdefghij1234567890abcdef"].join("_");
  const fakeDbPass = "SuperFakeDbPass42";
  const fakePemHeader = ["-----BEGIN", "RSA PRIVATE KEY-----"].join(" ");
  const fixture = [
    `const tok = "${fakeGhToken}";`,
    `const url = "postgres://admin:${fakeDbPass}@db.internal:5432/eqso";`,
    `const key = "${fakePemHeader}";`,
  ].join("\n");

  const findings = scanContent("artifacts/api-server/src/config.ts", fixture);
  const ruleIds = findings.map((f) => f.ruleId);
  assert.ok(ruleIds.includes("github-token"));
  assert.ok(ruleIds.includes("db-url-with-password"));
  assert.ok(ruleIds.includes("private-key"));

  const report = formatFindingsReport(findings);
  assert.equal(report.includes(fakeGhToken), false);
  assert.equal(report.includes(fakeDbPass), false);

  const pcapFindings = scanContent("artifacts/api-server/capture.pcapng", "");
  assert.equal(pcapFindings.length, 1);
  assert.equal(pcapFindings[0].ruleId, "forbidden-pcap");

  // Unquoted env / YAML secret assignments
  const fakeUnquotedPass = "UnquotedSmtp9876";
  const envFixture = [
    `SMTP_PASS=${fakeUnquotedPass}`,
    `EQSO_PASSWORD: $EQSO_PASSWORD`,
    `SESSION_SECRET=\${SESSION_SECRET}`,
  ].join("\n");
  const envFindings = scanContent("deploy/prod.env", envFixture);
  assert.equal(envFindings.length, 1);
  assert.equal(envFindings[0].line, 1);
  assert.equal(formatFindingsReport(envFindings).includes(fakeUnquotedPass), false);
});

test("allows null, env lookups, placeholders, and justified inline exceptions (but rejects bare ignore)", () => {
  const bareIgnoreComment = "// secret-scan:" + "ignore";
  const fixture = [
    `const a = { defaultPassword: null };`,
    `const b = { SMTP_PASS: process.env.SMTP_PASS };`,
    `const c = { password: "TOKEN-DEL-ADMIN" };`,
    `const d = { defaultPassword: "FixtureValido99" }; // secret-scan:ignore (fixture documentado)`,
    `const e = { defaultPassword: "${"SinMotivo" + "99"}" }; ${bareIgnoreComment}`,
  ].join("\n");

  const findings = scanContent("artifacts/api-server/src/example.ts", fixture);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].line, 5, "bare secret-scan:ignore without reason must not suppress finding");
});

test("CLI exits non-zero on temp file with secret and never prints the secret value", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "secret-scan-test-"));
  const badFile = path.join(tmpDir, "seed.ts");
  const fakeSecret = "NeverPrintThisSecret777";
  fs.writeFileSync(badFile, `export const s = { defaultPassword: "${fakeSecret}" };\n`, "utf8");

  try {
    let failed = false;
    try {
      execFileSync(process.execPath, ["scripts/secret-scan.mjs", "--files", badFile], {
        encoding: "utf8",
        stdio: "pipe",
      });
    } catch (err) {
      failed = true;
      const stderr = String(err.stderr ?? "");
      const stdout = String(err.stdout ?? "");
      assert.equal(stderr.includes(fakeSecret), false);
      assert.equal(stdout.includes(fakeSecret), false);
      assert.match(stderr, /hardcoded-sensitive-literal/);
    }
    assert.equal(failed, true, "CLI must exit with non-zero status when a secret is found");

    // Clean file passes
    const goodFile = path.join(tmpDir, "clean.ts");
    fs.writeFileSync(goodFile, `export const s = { defaultPassword: null };\n`, "utf8");
    assert.deepEqual(scanFile(goodFile, tmpDir), []);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
