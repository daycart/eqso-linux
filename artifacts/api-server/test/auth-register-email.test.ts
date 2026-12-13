import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import express from "express";
import {
  buildAdminPanelUrl,
  buildNewUserEmailPayload,
  buildUserStatusEmailPayload,
  clearEmailHistory,
  getEmailHistory,
  getMailerConfigStatus,
  normalizeOptionalEmail,
  notifyAdminNewRegistration,
  notifyUserStatusChange,
  sendAdminTestEmail,
  type MailerLogger,
  type MailTransportLike,
} from "../src/lib/mailer";
import { createSession, hashPassword } from "../src/lib/auth";
import {
  createAuthRouter,
  type AuthUserRecord,
  type AuthUserRepo,
} from "../src/routes/auth";
import adminRouter, {
  createAdminUserLifecycleRouter,
  type AdminLifecycleUser,
  type AdminUserLifecycleRepo,
} from "../src/routes/admin";
import { createFailureRateLimiter, createIpRateLimiter } from "../src/lib/rate-limit";

function createMemoryLogger() {
  const entries: Array<{ level: "info" | "warn" | "error"; obj: Record<string, unknown>; msg: string }> = [];
  const logger: MailerLogger = {
    info: (obj, msg) => entries.push({ level: "info", obj, msg }),
    warn: (obj, msg) => entries.push({ level: "warn", obj, msg }),
    error: (obj, msg) => entries.push({ level: "error", obj, msg }),
  };
  return { logger, entries };
}

function createInMemoryRepo(initialAdmins = 1) {
  const users: AuthUserRecord[] = [];
  for (let i = 0; i < initialAdmins; i += 1) {
    users.push({
      id: i + 1,
      callsign: `ADMIN${i + 1}`,
      passwordHash: "hash",
      isRelay: false,
      active: true,
      status: "active",
      role: "admin",
      isAdmin: true,
      relayCallsign: null,
    });
  }

  const repo: AuthUserRepo = {
    async findByCallsign(callsign) {
      return users.find((u) => u.callsign === callsign) ?? null;
    },
    async countAdmins() {
      return users.filter((u) => u.role === "admin").length;
    },
    async createUser(data) {
      users.push({
        id: users.length + 1,
        callsign: data.callsign,
        email: data.email,
        passwordHash: data.passwordHash,
        isRelay: data.isRelay,
        active: data.active,
        status: data.status,
        role: data.role,
        isAdmin: data.role === "admin",
        relayCallsign: null,
      });
    },
    async touchLastLogin() {},
  };

  return { repo, users };
}

async function startAuthServer(router: express.Router) {
  const app = express();
  app.use(express.json());
  app.use("/api/auth", router);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert(address && typeof address === "object");
  const baseUrl = `http://127.0.0.1:${address.port}`;
  return {
    baseUrl,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.closeAllConnections?.();
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

test("getMailerConfigStatus reports missing variables clearly", () => {
  const empty = getMailerConfigStatus({});
  assert.equal(empty.configured, false);
  assert.deepEqual(empty.missing, ["SMTP_HOST", "ADMIN_NOTIFY_EMAIL", "MAIL_FROM"]);
  assert.equal(empty.adminPanelUrl, "https://app.eqsoweb.com/?admin=pending");

  const partialAuth = getMailerConfigStatus({
    SMTP_HOST: "smtp.example.com",
    SMTP_USER: "alerts@example.com",
    ADMIN_NOTIFY_EMAIL: "admin@example.com",
  });
  assert.equal(partialAuth.configured, false);
  assert.deepEqual(partialAuth.missing, ["SMTP_PASS"]);

  const valid = getMailerConfigStatus({
    SMTP_HOST: "smtp.example.com",
    SMTP_PORT: "465",
    SMTP_USER: "alerts@example.com",
    SMTP_PASS: "super-secret", // secret-scan:ignore (fixture sintético de prueba unitaria)
    MAIL_FROM: "eqsoweb <alerts@example.com>",
    ADMIN_NOTIFY_EMAIL: "admin@example.com, backup@example.com",
    APP_PUBLIC_URL: "https://app.eqsoweb.com/",
  });
  assert.equal(valid.configured, true);
  assert.deepEqual(valid.missing, []);
  assert.equal(valid.port, 465);
  assert.equal(valid.secure, true);
  assert.equal(valid.hasAuth, true);
  assert.equal(valid.adminPanelUrl, "https://app.eqsoweb.com/?admin=pending");
  assert.equal("pass" in valid, false);
});

test("buildNewUserEmailPayload includes callsign, account type, timestamp and direct admin URL", () => {
  const url = buildAdminPanelUrl("https://app.eqsoweb.com");
  const payload = buildNewUserEmailPayload(
    {
      callsign: "30AS123",
      isRelay: true,
      registeredAt: new Date("2026-12-13T15:30:00.000Z"),
    },
    url,
  );

  assert.equal(payload.subject, "[eqsoweb] Nuevo registro pendiente: 30AS123");
  assert.match(payload.text, /Indicativo: 30AS123/);
  assert.match(payload.text, /Tipo de cuenta: Radioenlace/);
  assert.match(payload.text, /13\/12\/2026/);
  assert.match(payload.text, /https:\/\/app\.eqsoweb\.com\/\?admin=pending/);
  assert.match(payload.html, /30AS123/);
  assert.match(payload.html, /https:\/\/app\.eqsoweb\.com\/\?admin=pending/);
});

test("notifyAdminNewRegistration skips cleanly with warning when SMTP is not configured", async () => {
  const { logger, entries } = createMemoryLogger();
  const res = await notifyAdminNewRegistration(
    { callsign: "EA4TEST", isRelay: false },
    { env: {}, logger },
  );

  assert.equal(res.sent, false);
  assert.equal(res.skipped, true);
  assert.deepEqual(res.missing, ["SMTP_HOST", "ADMIN_NOTIFY_EMAIL", "MAIL_FROM"]);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].level, "warn");
});

test("notifyAdminNewRegistration sends email when configured and logs errors without throwing when SMTP fails", async () => {
  const env = {
    SMTP_HOST: "smtp.example.com",
    SMTP_PORT: "587",
    SMTP_USER: "noreply@eqsoweb.com",
    SMTP_PASS: "secret",
    MAIL_FROM: "eqsoweb <noreply@eqsoweb.com>",
    ADMIN_NOTIFY_EMAIL: "admin@eqsoweb.com",
    APP_PUBLIC_URL: "https://app.eqsoweb.com",
  };

  // Success path
  const sentMessages: Array<{ to: string; subject: string; text: string; html: string }> = [];
  let closed = false;
  const okLog = createMemoryLogger();
  const okRes = await notifyAdminNewRegistration(
    { callsign: "30CB99", isRelay: false, registeredAt: new Date("2026-12-13T15:00:00Z") },
    {
      env,
      logger: okLog.logger,
      createTransport: (): MailTransportLike => ({
        async sendMail(opts) {
          sentMessages.push({ to: opts.to, subject: opts.subject, text: opts.text, html: opts.html });
          return { messageId: "msg-123" };
        },
        close() {
          closed = true;
        },
      }),
    },
  );
  assert.equal(okRes.sent, true);
  assert.equal(okRes.messageId, "msg-123");
  assert.equal(closed, true);
  assert.equal(sentMessages.length, 1);
  assert.equal(sentMessages[0].to, "admin@eqsoweb.com");
  assert.match(sentMessages[0].text, /30CB99/);

  // Failure path — must resolve without throwing and log error
  const errLog = createMemoryLogger();
  const failRes = await notifyAdminNewRegistration(
    { callsign: "30CB99", isRelay: false },
    {
      env,
      logger: errLog.logger,
      createTransport: (): MailTransportLike => ({
        async sendMail() {
          throw new Error("ECONNREFUSED smtp.example.com:587");
        },
      }),
    },
  );
  assert.equal(failRes.sent, false);
  assert.match(failRes.error ?? "", /ECONNREFUSED/);
  assert.equal(errLog.entries.some((e) => e.level === "error"), true);
});

test("sendAdminTestEmail validates configuration and reports success or failure", async () => {
  const unconfigured = await sendAdminTestEmail({ env: {} });
  assert.equal(unconfigured.ok, false);
  assert.ok(unconfigured.missing && unconfigured.missing.length > 0);

  const ok = await sendAdminTestEmail({
    env: {
      SMTP_HOST: "smtp.example.com",
      MAIL_FROM: "noreply@eqsoweb.com",
      ADMIN_NOTIFY_EMAIL: "admin@eqsoweb.com",
    },
    logger: createMemoryLogger().logger,
    createTransport: (): MailTransportLike => ({
      async sendMail() {
        return { messageId: "test-msg-1" };
      },
    }),
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.to, "admin@eqsoweb.com");
  assert.equal(ok.messageId, "test-msg-1");
});

test("POST /api/auth/register returns 202 pending when email succeeds, fails, or is slow", async () => {
  // 1. Succeeding email notification
  {
    const { repo } = createInMemoryRepo(1);
    const notified: Array<{ callsign: string; isRelay: boolean }> = [];
    const srv = await startAuthServer(
      createAuthRouter({
        repo,
        notifyAdmin: async (input) => {
          notified.push({ callsign: input.callsign, isRelay: input.isRelay });
          return { sent: true, messageId: "ok-1" };
        },
      }),
    );

    try {
      const resp = await fetch(`${srv.baseUrl}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ callsign: "30ea100", password: "secret", isRelay: false }),
      });
      assert.equal(resp.status, 202);
      const body = (await resp.json()) as { pending: boolean; callsign: string };
      assert.equal(body.pending, true);
      assert.equal(body.callsign, "30EA100");
      await new Promise((r) => setTimeout(r, 20));
      assert.deepEqual(notified, [{ callsign: "30EA100", isRelay: false }]);
    } finally {
      await srv.close();
    }
  }

  // 2. Failing email notification — registration MUST still return 202 pending
  {
    const { repo } = createInMemoryRepo(1);
    const errLog = createMemoryLogger();
    const srv = await startAuthServer(
      createAuthRouter({
        repo,
        logger: errLog.logger,
        notifyAdmin: async () => {
          throw new Error("SMTP timeout");
        },
      }),
    );

    try {
      const resp = await fetch(`${srv.baseUrl}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ callsign: "30EA200", password: "secret", isRelay: true }),
      });
      assert.equal(resp.status, 202);
      const body = (await resp.json()) as { pending: boolean; callsign: string };
      assert.equal(body.pending, true);
      assert.equal(body.callsign, "30EA200");
      await new Promise((r) => setTimeout(r, 20));
      assert.equal(errLog.entries.some((e) => e.level === "error"), true);
    } finally {
      await srv.close();
    }
  }

  // 3. Slow email notification — registration MUST NOT block waiting for SMTP
  {
    const { repo } = createInMemoryRepo(1);
    let resolveSlow!: () => void;
    const slowPromise = new Promise<void>((resolve) => {
      resolveSlow = resolve;
    });
    const srv = await startAuthServer(
      createAuthRouter({
        repo,
        notifyAdmin: async () => {
          await slowPromise;
          return { sent: true };
        },
      }),
    );

    try {
      const started = Date.now();
      const resp = await fetch(`${srv.baseUrl}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ callsign: "30EA300", password: "secret" }),
      });
      const elapsed = Date.now() - started;
      assert.equal(resp.status, 202);
      assert.ok(elapsed < 400, `Expected non-blocking response, took ${elapsed}ms`);
    } finally {
      resolveSlow();
      await srv.close();
    }
  }

  // 4. First admin auto-approval does NOT send pending notification
  {
    const { repo } = createInMemoryRepo(0);
    let notifyCalls = 0;
    const srv = await startAuthServer(
      createAuthRouter({
        repo,
        notifyAdmin: async () => {
          notifyCalls += 1;
          return { sent: true };
        },
      }),
    );

    try {
      const resp = await fetch(`${srv.baseUrl}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ callsign: "FIRSTADMIN", password: "secret" }),
      });
      assert.equal(resp.status, 200);
      const body = (await resp.json()) as { role: string; token: string };
      assert.equal(body.role, "admin");
      assert.ok(body.token);
      await new Promise((r) => setTimeout(r, 20));
      assert.equal(notifyCalls, 0);
    } finally {
      await srv.close();
    }
  }
});

test("normalizeOptionalEmail handles empty, valid and invalid email values", () => {
  assert.deepEqual(normalizeOptionalEmail(undefined), { email: null, valid: true });
  assert.deepEqual(normalizeOptionalEmail(""), { email: null, valid: true });
  assert.deepEqual(normalizeOptionalEmail("   "), { email: null, valid: true });
  assert.deepEqual(normalizeOptionalEmail("  EA4IKU@Example.COM "), {
    email: "ea4iku@example.com",
    valid: true,
  });
  assert.deepEqual(normalizeOptionalEmail("not-an-email"), { email: null, valid: false });
  assert.deepEqual(normalizeOptionalEmail("a@b"), { email: null, valid: false });
});

test("POST /api/auth/register saves optional email and rejects malformed email", async () => {
  const { repo, users } = createInMemoryRepo(1);
  const notified: Array<{ callsign: string; email?: string | null }> = [];
  const srv = await startAuthServer(
    createAuthRouter({
      repo,
      notifyAdmin: async (input) => {
        notified.push({ callsign: input.callsign, email: input.email });
        return { sent: true };
      },
    }),
  );

  try {
    const badResp = await fetch(`${srv.baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ callsign: "30BAD1", password: "secret", email: "correo-invalido" }),
    });
    assert.equal(badResp.status, 400);

    const okResp = await fetch(`${srv.baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ callsign: "30OK1", password: "secret", email: "Usuario@Ejemplo.com" }),
    });
    assert.equal(okResp.status, 202);
    const saved = users.find((u) => u.callsign === "30OK1");
    assert.equal(saved?.email, "usuario@ejemplo.com");
    await new Promise((r) => setTimeout(r, 20));
    assert.deepEqual(notified, [{ callsign: "30OK1", email: "usuario@ejemplo.com" }]);
  } finally {
    await srv.close();
  }
});

test("buildUserStatusEmailPayload and notifyUserStatusChange handle approval, rejection and SMTP errors", async () => {
  const approved = buildUserStatusEmailPayload(
    { callsign: "30AS55", status: "active" },
    "https://app.eqsoweb.com",
  );
  assert.match(approved.subject, /aprobada/i);
  assert.match(approved.text, /30AS55/);
  assert.match(approved.text, /https:\/\/app\.eqsoweb\.com/);

  const rejected = buildUserStatusEmailPayload(
    { callsign: "30AS55", status: "inactive" },
    "https://app.eqsoweb.com",
  );
  assert.match(rejected.subject, /rechazada/i);
  assert.match(rejected.text, /30AS55/);

  // No email -> skips cleanly without warning
  const skipRes = await notifyUserStatusChange(
    { callsign: "30AS55", email: null, status: "active" },
    { env: {} },
  );
  assert.equal(skipRes.sent, false);
  assert.equal(skipRes.skipped, true);

  // Works even when ADMIN_NOTIFY_EMAIL is omitted (only SMTP + MAIL_FROM required)
  const sent: Array<{ to: string; subject: string }> = [];
  const envWithoutAdmin = {
    SMTP_HOST: "smtp.example.com",
    MAIL_FROM: "eqsoweb <noreply@eqsoweb.com>",
    APP_PUBLIC_URL: "https://app.eqsoweb.com",
  };
  const okRes = await notifyUserStatusChange(
    { callsign: "30AS55", email: "user@example.com", status: "active" },
    {
      env: envWithoutAdmin,
      logger: createMemoryLogger().logger,
      createTransport: (): MailTransportLike => ({
        async sendMail(opts) {
          sent.push({ to: opts.to, subject: opts.subject });
          return { messageId: "user-msg-1" };
        },
      }),
    },
  );
  assert.equal(okRes.sent, true);
  assert.deepEqual(sent, [
    { to: "user@example.com", subject: "[eqsoweb] Tu cuenta 30AS55 ha sido aprobada" },
  ]);

  // Failing SMTP -> logs error and resolves without throwing
  const errLog = createMemoryLogger();
  const failRes = await notifyUserStatusChange(
    { callsign: "30AS55", email: "user@example.com", status: "inactive" },
    {
      env: envWithoutAdmin,
      logger: errLog.logger,
      createTransport: (): MailTransportLike => ({
        async sendMail() {
          throw new Error("SMTP 421 temporary error");
        },
      }),
    },
  );
  assert.equal(failRes.sent, false);
  assert.match(failRes.error ?? "", /421/);
  assert.equal(errLog.entries.some((e) => e.level === "error"), true);
});

test("Admin approval and rejection routes trigger user emails only for pending accounts and never fail on SMTP errors", async () => {
  const rows: AdminLifecycleUser[] = [
    { id: 1, callsign: "30PEND1", email: "pend1@example.com", status: "pending" },
    { id: 2, callsign: "30PEND2", email: "pend2@example.com", status: "pending" },
    { id: 3, callsign: "30PEND3", email: "pend3@example.com", status: "pending" },
    { id: 4, callsign: "30NOEMAIL", email: null, status: "pending" },
    { id: 5, callsign: "30ACTIVE", email: "active@example.com", status: "active" },
  ];

  const repo: AdminUserLifecycleRepo = {
    async findById(id) {
      return rows.find((u) => u.id === id) ?? null;
    },
    async updateStatus(id, status) {
      const target = rows.find((u) => u.id === id);
      if (target) target.status = status;
    },
    async deleteById(id) {
      const idx = rows.findIndex((u) => u.id === id);
      if (idx >= 0) rows.splice(idx, 1);
    },
  };

  const notifications: Array<{ callsign: string; email: string | null | undefined; status: "active" | "inactive" }> = [];
  const errLog = createMemoryLogger();

  const app = express();
  app.use(express.json());
  app.use(
    "/api/admin",
    createAdminUserLifecycleRouter({
      repo,
      logger: errLog.logger,
      notifyUser: async (input) => {
        notifications.push(input);
        if (input.callsign === "30PEND3") {
          throw new Error("Simulated SMTP failure");
        }
        return { sent: true };
      },
    }),
  );

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert(address && typeof address === "object");
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    // 1. Approve pending user (pending -> active) -> sends approval email
    const approveRes = await fetch(`${baseUrl}/api/admin/users/1/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "active" }),
    });
    assert.equal(approveRes.status, 200);

    // 2. Reject pending user via status (pending -> inactive) -> sends rejection email
    const rejectStatusRes = await fetch(`${baseUrl}/api/admin/users/2/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "inactive" }),
    });
    assert.equal(rejectStatusRes.status, 200);

    // 3. Reject pending user via DELETE -> sends rejection email and succeeds even when SMTP throws
    const rejectDeleteRes = await fetch(`${baseUrl}/api/admin/users/3`, {
      method: "DELETE",
    });
    assert.equal(rejectDeleteRes.status, 200);

    // 4. Pending user without email -> succeeds and does not call notifyUser
    const noEmailRes = await fetch(`${baseUrl}/api/admin/users/4/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "active" }),
    });
    assert.equal(noEmailRes.status, 200);

    // 5. Non-pending transitions (active -> inactive, inactive -> active, delete active) -> NO email
    const deactivateRes = await fetch(`${baseUrl}/api/admin/users/5/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "inactive" }),
    });
    assert.equal(deactivateRes.status, 200);

    const reactivateRes = await fetch(`${baseUrl}/api/admin/users/5/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "active" }),
    });
    assert.equal(reactivateRes.status, 200);

    const deleteActiveRes = await fetch(`${baseUrl}/api/admin/users/5`, {
      method: "DELETE",
    });
    assert.equal(deleteActiveRes.status, 200);

    await new Promise((r) => setTimeout(r, 30));

    assert.deepEqual(notifications, [
      { callsign: "30PEND1", email: "pend1@example.com", status: "active" },
      { callsign: "30PEND2", email: "pend2@example.com", status: "inactive" },
      { callsign: "30PEND3", email: "pend3@example.com", status: "inactive" },
    ]);
    assert.equal(errLog.entries.some((e) => e.level === "error"), true);
  } finally {
    server.closeAllConnections?.();
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
});

test("POST /api/auth/register enforces per-IP rate limit with 429 before creating users or sending emails", async () => {
  const { repo, users } = createInMemoryRepo(1);
  const notified: string[] = [];
  const warnLog = createMemoryLogger();
  let currentTime = 1_700_000_000_000;
  const windowMs = 60_000;

  const rateLimiter = createIpRateLimiter({
    windowMs,
    maxRequests: 2,
    now: () => currentTime,
    logger: warnLog.logger,
  });

  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json());
  app.use(
    "/api/auth",
    createAuthRouter({
      repo,
      registerRateLimiter: rateLimiter,
      notifyAdmin: async (input) => {
        notified.push(input.callsign);
        return { sent: true };
      },
    }),
  );

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert(address && typeof address === "object");
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    // First 2 registrations from IP 203.0.113.10 succeed
    for (const cs of ["30RL1", "30RL2"]) {
      const resp = await fetch(`${baseUrl}/api/auth/register`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Forwarded-For": "203.0.113.10",
        },
        body: JSON.stringify({ callsign: cs, password: "secret" }),
      });
      assert.equal(resp.status, 202);
    }

    // 3rd registration from same IP is blocked with 429 before creating user or emailing admin
    const blocked = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Forwarded-For": "203.0.113.10",
      },
      body: JSON.stringify({ callsign: "30RL3", password: "secret" }),
    });
    assert.equal(blocked.status, 429);
    const retryAfter = Number(blocked.headers.get("retry-after"));
    assert.ok(Number.isFinite(retryAfter) && retryAfter > 0);
    const blockedBody = (await blocked.json()) as { error: string; retryAfterSeconds: number };
    assert.match(blockedBody.error, /demasiados intentos/i);
    assert.ok(blockedBody.retryAfterSeconds > 0);

    // Spoofing leftmost X-Forwarded-For entry cannot bypass trust proxy = 1
    const spoofed = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Forwarded-For": "198.51.100.99, 203.0.113.10",
      },
      body: JSON.stringify({ callsign: "30RL4", password: "secret" }),
    });
    assert.equal(spoofed.status, 429);

    // Different IP is unaffected and still succeeds
    const otherIp = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Forwarded-For": "203.0.113.20",
      },
      body: JSON.stringify({ callsign: "30OTHER1", password: "secret" }),
    });
    assert.equal(otherIp.status, 202);

    await new Promise((r) => setTimeout(r, 25));

    // Blocked callsigns were NEVER created and NEVER triggered emails
    assert.equal(users.some((u) => u.callsign === "30RL3"), false);
    assert.equal(users.some((u) => u.callsign === "30RL4"), false);
    assert.deepEqual(notified, ["30RL1", "30RL2", "30OTHER1"]);
    assert.equal(warnLog.entries.some((e) => e.level === "warn"), true);

    // Once the window expires, 203.0.113.10 can register again
    currentTime += windowMs + 1000;
    const afterWindow = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Forwarded-For": "203.0.113.10",
      },
      body: JSON.stringify({ callsign: "30RL5", password: "secret" }),
    });
    assert.equal(afterWindow.status, 202);
    await new Promise((r) => setTimeout(r, 25));
    assert.equal(users.some((u) => u.callsign === "30RL5"), true);
    assert.deepEqual(notified, ["30RL1", "30RL2", "30OTHER1", "30RL5"]);
  } finally {
    server.closeAllConnections?.();
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
});

test("Email history records sent/failed/skipped attempts, redacts SMTP_PASS, bounds size, and requires admin auth", async () => {
  clearEmailHistory();

  const env = {
    SMTP_HOST: "smtp.example.com",
    SMTP_PORT: "587",
    SMTP_USER: "noreply@eqsoweb.com",
    SMTP_PASS: "TOP_SECRET_SMTP_PASS",
    MAIL_FROM: "eqsoweb <noreply@eqsoweb.com>",
    ADMIN_NOTIFY_EMAIL: "admin@eqsoweb.com",
  };
  const silentLog = createMemoryLogger().logger;

  // 1. Sent admin registration notification
  await notifyAdminNewRegistration(
    { callsign: "30HIST1", isRelay: false },
    {
      env,
      logger: silentLog,
      createTransport: (): MailTransportLike => ({
        async sendMail() {
          return { messageId: "hist-1" };
        },
      }),
    },
  );

  // 2. Failed user approval email whose error accidentally mentions SMTP_PASS -> must be redacted
  await notifyUserStatusChange(
    { callsign: "30HIST2", email: "hist2@example.com", status: "active" },
    {
      env,
      logger: silentLog,
      createTransport: (): MailTransportLike => ({
        async sendMail() {
          throw new Error("Auth failed for TOP_SECRET_SMTP_PASS on smtp.example.com");
        },
      }),
    },
  );

  // 3. Skipped test email when unconfigured
  await sendAdminTestEmail({ env: {}, logger: silentLog });

  const all = getEmailHistory();
  assert.equal(all.length, 3);
  assert.equal(all[0].kind, "admin_test");
  assert.equal(all[0].outcome, "skipped");
  assert.equal(all[1].kind, "user_approved");
  assert.equal(all[1].callsign, "30HIST2");
  assert.equal(all[1].outcome, "failed");
  assert.equal(all[1].error?.includes("TOP_SECRET_SMTP_PASS"), false);
  assert.equal(all[1].error?.includes("***"), true);
  assert.equal(all[2].kind, "admin_new_registration");
  assert.equal(all[2].callsign, "30HIST1");
  assert.equal(all[2].outcome, "sent");

  // 4. Route GET /api/admin/email/history protected by requireAdmin
  const app = express();
  app.use(express.json());
  app.use("/api/admin", adminRouter);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert(address && typeof address === "object");
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const unauth = await fetch(`${baseUrl}/api/admin/email/history`);
    assert.equal(unauth.status, 401);

    const userToken = createSession("30USER", false, "user");
    const forbidden = await fetch(`${baseUrl}/api/admin/email/history`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    assert.equal(forbidden.status, 403);

    const adminToken = createSession("30ADMIN", false, "admin");
    const ok = await fetch(`${baseUrl}/api/admin/email/history?limit=2`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(ok.status, 200);
    const body = (await ok.json()) as { entries: Array<{ kind: string; outcome: string }> };
    assert.equal(body.entries.length, 2);
    assert.equal(body.entries[0].kind, "admin_test");
    assert.equal(body.entries[1].kind, "user_approved");
  } finally {
    server.closeAllConnections?.();
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
    clearEmailHistory();
  }
});

test("POST /api/auth/login allows valid logins and blocks brute-force floods per IP with 429", async () => {
  const { repo, users } = createInMemoryRepo(1);
  const passwordHash = await hashPassword("secret");
  users.push({
    id: 1,
    callsign: "30LOGIN1",
    email: null,
    passwordHash,
    isRelay: false,
    active: true,
    status: "active",
    role: "user",
    isAdmin: false,
    relayCallsign: null,
  });

  let lookupCount = 0;
  const trackedRepo: AuthUserRepo = {
    ...repo,
    async findByCallsign(callsign: string) {
      lookupCount += 1;
      return repo.findByCallsign(callsign);
    },
  };

  let currentTime = 1_700_000_000_000;
  const windowMs = 60_000;
  const warnLog = createMemoryLogger();
  const loginRateLimiter = createIpRateLimiter({
    windowMs,
    maxRequests: 3,
    now: () => currentTime,
    logger: warnLog.logger,
    message:
      "Demasiados intentos de inicio de sesión desde esta dirección. Inténtalo de nuevo más tarde.",
  });

  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json());
  app.use(
    "/api/auth",
    createAuthRouter({
      repo: trackedRepo,
      loginRateLimiter,
    }),
  );

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert(address && typeof address === "object");
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    // 1. Valid login succeeds
    const valid = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Forwarded-For": "203.0.113.50",
      },
      body: JSON.stringify({ callsign: "30LOGIN1", password: "secret" }),
    });
    assert.equal(valid.status, 200);
    const validBody = (await valid.json()) as { token?: string; callsign?: string };
    assert.ok(validBody.token);
    assert.equal(validBody.callsign, "30LOGIN1");

    // 2. Two bad attempts still get 401 (total 3 hits = maxRequests)
    for (let i = 0; i < 2; i += 1) {
      const bad = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Forwarded-For": "203.0.113.50",
        },
        body: JSON.stringify({ callsign: "30LOGIN1", password: "wrong" }),
      });
      assert.equal(bad.status, 401);
    }

    const lookupsBeforeBlock = lookupCount;

    // 3. 4th attempt from same IP is blocked with 429 BEFORE hitting DB/scrypt
    const blocked = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Forwarded-For": "203.0.113.50",
      },
      body: JSON.stringify({ callsign: "30LOGIN1", password: "secret" }),
    });
    assert.equal(blocked.status, 429);
    const retryAfter = Number(blocked.headers.get("retry-after"));
    assert.ok(Number.isFinite(retryAfter) && retryAfter > 0);
    const blockedBody = (await blocked.json()) as { error: string; retryAfterSeconds: number };
    assert.match(blockedBody.error, /demasiados intentos de inicio de sesi/i);
    assert.equal(lookupCount, lookupsBeforeBlock, "rate-limited login must not query DB");

    // 4. Different IP is unaffected and succeeds
    const otherIp = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Forwarded-For": "203.0.113.60",
      },
      body: JSON.stringify({ callsign: "30LOGIN1", password: "secret" }),
    });
    assert.equal(otherIp.status, 200);

    // 5. After window expires, 203.0.113.50 can log in again
    currentTime += windowMs + 1000;
    const recovered = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Forwarded-For": "203.0.113.50",
      },
      body: JSON.stringify({ callsign: "30LOGIN1", password: "secret" }),
    });
    assert.equal(recovered.status, 200);
  } finally {
    server.closeAllConnections?.();
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
});

test("POST /api/auth/login blocks distributed brute-force per callsign across distinct IPs and resets on valid login", async () => {
  const { repo, users } = createInMemoryRepo(1);
  const passwordHash = await hashPassword("secret");
  users.push(
    {
      id: 1,
      callsign: "30DIST1",
      email: null,
      passwordHash,
      isRelay: false,
      active: true,
      status: "active",
      role: "admin",
      isAdmin: true,
      relayCallsign: null,
    },
    {
      id: 2,
      callsign: "30DIST2",
      email: null,
      passwordHash,
      isRelay: false,
      active: true,
      status: "active",
      role: "user",
      isAdmin: false,
      relayCallsign: null,
    },
  );

  let lookupCount = 0;
  const trackedRepo: AuthUserRepo = {
    ...repo,
    async findByCallsign(callsign: string) {
      lookupCount += 1;
      return repo.findByCallsign(callsign);
    },
  };

  let currentTime = 1_700_000_000_000;
  const windowMs = 60_000;
  const warnLog = createMemoryLogger();
  const loginCallsignLimiter = createFailureRateLimiter({
    windowMs,
    maxFailures: 3,
    now: () => currentTime,
  });

  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json());
  app.use(
    "/api/auth",
    createAuthRouter({
      repo: trackedRepo,
      logger: warnLog.logger,
      loginRateLimiter: createIpRateLimiter({
        windowMs,
        maxRequests: 50,
        now: () => currentTime,
      }),
      loginCallsignLimiter,
    }),
  );

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert(address && typeof address === "object");
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    // 1. Two failed attempts from distinct IPs, followed by a valid login -> counter must reset
    for (const ip of ["203.0.113.101", "203.0.113.102"]) {
      const r = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Forwarded-For": ip },
        body: JSON.stringify({ callsign: "30DIST1", password: "wrong" }),
      });
      assert.equal(r.status, 401);
    }

    const validReset = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Forwarded-For": "203.0.113.103" },
      body: JSON.stringify({ callsign: "30DIST1", password: "secret" }),
    });
    assert.equal(validReset.status, 200);

    // 2. Three new failed attempts from 3 DIFFERENT IPs reach maxFailures (3)
    for (const ip of ["203.0.113.111", "203.0.113.112", "203.0.113.113"]) {
      const r = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Forwarded-For": ip },
        body: JSON.stringify({ callsign: "30DIST1", password: "wrong" }),
      });
      assert.equal(r.status, 401);
    }

    const lookupsBeforeBlock = lookupCount;

    // 3. 4th attempt from a brand-new IP is blocked with 429 BEFORE DB lookup
    const blocked = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Forwarded-For": "203.0.113.114" },
      body: JSON.stringify({ callsign: "30DIST1", password: "secret" }),
    });
    assert.equal(blocked.status, 429);
    const retryAfter = Number(blocked.headers.get("retry-after"));
    assert.ok(Number.isFinite(retryAfter) && retryAfter > 0);
    const blockedBody = (await blocked.json()) as { error: string; retryAfterSeconds: number };
    assert.match(blockedBody.error, /demasiados intentos fallidos para este indicativo/i);
    assert.equal(lookupCount, lookupsBeforeBlock, "callsign-blocked login must not query DB");

    // 4. Another callsign is unaffected
    const otherUser = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Forwarded-For": "203.0.113.115" },
      body: JSON.stringify({ callsign: "30DIST2", password: "secret" }),
    });
    assert.equal(otherUser.status, 200);

    // 5. After sliding window expires, 30DIST1 can log in again
    currentTime += windowMs + 1000;
    const recovered = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Forwarded-For": "203.0.113.116" },
      body: JSON.stringify({ callsign: "30DIST1", password: "secret" }),
    });
    assert.equal(recovered.status, 200);
  } finally {
    server.closeAllConnections?.();
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
});

test("PATCH /api/admin/users/:id/email updates/clears/validates email and rejection forwards optional reason to email payload", async () => {
  const withReason = buildUserStatusEmailPayload(
    { callsign: "30REJ1", status: "inactive", reason: "Indicativo <no autorizado> en ASORAPA" },
    "https://app.eqsoweb.com",
  );
  assert.match(withReason.text, /Motivo indicado por el administrador: Indicativo <no autorizado> en ASORAPA/);
  assert.match(withReason.html, /Indicativo &lt;no autorizado&gt; en ASORAPA/);

  const withoutReason = buildUserStatusEmailPayload(
    { callsign: "30REJ1", status: "inactive", reason: "   " },
    "https://app.eqsoweb.com",
  );
  assert.equal(withoutReason.text.includes("Motivo indicado"), false);
  assert.equal(withoutReason.html.includes("Motivo"), false);

  const users: AdminLifecycleUser[] = [
    { id: 1, callsign: "30OLD1", email: null, status: "active" },
    { id: 2, callsign: "30PEND2", email: "pend2@example.com", status: "pending" },
  ];
  const notifications: Array<{ callsign: string; email: string | null | undefined; status: string; reason?: string | null }> = [];

  const repo: AdminUserLifecycleRepo = {
    async findById(id) {
      return users.find((u) => u.id === id) ?? null;
    },
    async updateStatus(id, status) {
      const u = users.find((x) => x.id === id);
      if (u) u.status = status;
    },
    async updateEmail(id, email) {
      const u = users.find((x) => x.id === id);
      if (u) u.email = email;
    },
    async deleteById(id) {
      const idx = users.findIndex((x) => x.id === id);
      if (idx !== -1) users.splice(idx, 1);
    },
  };

  const app = express();
  app.use(express.json());
  app.use(
    "/api/admin",
    createAdminUserLifecycleRouter({
      repo,
      notifyUser: async (input) => {
        notifications.push(input);
        return { sent: true };
      },
    }),
  );

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert(address && typeof address === "object");
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const setEmail = await fetch(`${baseUrl}/api/admin/users/1/email`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "  Socio@Example.COM " }),
    });
    assert.equal(setEmail.status, 200);
    assert.deepEqual(await setEmail.json(), { id: 1, email: "socio@example.com" });
    assert.equal(users[0].email, "socio@example.com");

    const badEmail = await fetch(`${baseUrl}/api/admin/users/1/email`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "no-es-un-email" }),
    });
    assert.equal(badEmail.status, 400);

    const clearEmail = await fetch(`${baseUrl}/api/admin/users/1/email`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "" }),
    });
    assert.equal(clearEmail.status, 200);
    assert.deepEqual(await clearEmail.json(), { id: 1, email: null });
    assert.equal(users[0].email, null);

    const missing = await fetch(`${baseUrl}/api/admin/users/999/email`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "ok@example.com" }),
    });
    assert.equal(missing.status, 404);

    const rej = await fetch(`${baseUrl}/api/admin/users/2/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "inactive", reason: "  Falta licencia CB27  " }),
    });
    assert.equal(rej.status, 200);
    await new Promise((r) => setTimeout(r, 25));
    assert.equal(notifications.length, 1);
    assert.equal(notifications[0].callsign, "30PEND2");
    assert.equal(notifications[0].status, "inactive");
    assert.equal(notifications[0].reason, "Falta licencia CB27");
  } finally {
    server.closeAllConnections?.();
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
});
