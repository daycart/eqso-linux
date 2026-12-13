import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import express from "express";
import {
  buildAdminPanelUrl,
  buildNewUserEmailPayload,
  getMailerConfigStatus,
  notifyAdminNewRegistration,
  sendAdminTestEmail,
  type MailerLogger,
  type MailTransportLike,
} from "../src/lib/mailer";
import {
  createAuthRouter,
  type AuthUserRecord,
  type AuthUserRepo,
} from "../src/routes/auth";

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
    SMTP_PASS: "super-secret",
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
