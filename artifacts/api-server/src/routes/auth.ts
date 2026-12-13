import { Router } from "express";
import { db, usersTable } from "@workspace/db";
import { eq, count } from "drizzle-orm";
import { hashPassword, verifyPassword, createSession } from "../lib/auth";
import { logger } from "../lib/logger";
import {
  normalizeOptionalEmail,
  notifyAdminNewRegistration,
  type MailSendResult,
  type NewUserRegistrationEmailInput,
} from "../lib/mailer";
import {
  createFailureRateLimiter,
  createIpRateLimiter,
  type FailureRateLimiter,
  type IpRateLimiter,
} from "../lib/rate-limit";

const DEFAULT_REGISTER_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const DEFAULT_REGISTER_MAX_REQUESTS = 5;
const DEFAULT_LOGIN_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const DEFAULT_LOGIN_MAX_REQUESTS = 10;
const DEFAULT_LOGIN_CALLSIGN_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const DEFAULT_LOGIN_CALLSIGN_MAX_FAILURES = 5;

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export interface AuthUserRecord {
  id: number;
  callsign: string;
  email?: string | null;
  passwordHash: string;
  isRelay: boolean;
  active: boolean;
  status: string;
  role: string;
  isAdmin: boolean;
  relayCallsign: string | null;
}

export interface AuthUserRepo {
  findByCallsign: (callsign: string) => Promise<AuthUserRecord | null>;
  countAdmins: () => Promise<number>;
  createUser: (data: {
    callsign: string;
    email: string | null;
    passwordHash: string;
    isRelay: boolean;
    active: boolean;
    status: "active" | "pending";
    role: "admin" | "user";
  }) => Promise<void>;
  touchLastLogin: (id: number) => Promise<void>;
}

const defaultUserRepo: AuthUserRepo = {
  async findByCallsign(callsign: string) {
    const [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.callsign, callsign))
      .limit(1);
    return user ?? null;
  },
  async countAdmins() {
    const [{ adminCount }] = await db
      .select({ adminCount: count() })
      .from(usersTable)
      .where(eq(usersTable.role, "admin"));
    return Number(adminCount);
  },
  async createUser(data) {
    await db.insert(usersTable).values(data);
  },
  async touchLastLogin(id: number) {
    await db.update(usersTable).set({ lastLogin: new Date() }).where(eq(usersTable.id, id));
  },
};

export interface AuthRouterDeps {
  repo?: AuthUserRepo;
  notifyAdmin?: (input: NewUserRegistrationEmailInput) => Promise<MailSendResult>;
  logger?: {
    warn?: (obj: Record<string, unknown>, msg: string) => void;
    error: (obj: Record<string, unknown>, msg: string) => void;
  };
  registerRateLimiter?: IpRateLimiter;
  loginRateLimiter?: IpRateLimiter;
  loginCallsignLimiter?: FailureRateLimiter;
}

export function createAuthRouter(deps: AuthRouterDeps = {}): Router {
  const repo = deps.repo ?? defaultUserRepo;
  const notifyAdmin = deps.notifyAdmin ?? ((input) => notifyAdminNewRegistration(input));
  const log = deps.logger ?? logger;
  const registerRateLimiter =
    deps.registerRateLimiter ??
    createIpRateLimiter({
      windowMs: parsePositiveInt(
        process.env.REGISTER_RATE_LIMIT_WINDOW_MS,
        DEFAULT_REGISTER_WINDOW_MS,
      ),
      maxRequests: parsePositiveInt(
        process.env.REGISTER_RATE_LIMIT_MAX,
        DEFAULT_REGISTER_MAX_REQUESTS,
      ),
    });
  const loginRateLimiter =
    deps.loginRateLimiter ??
    createIpRateLimiter({
      windowMs: parsePositiveInt(
        process.env.LOGIN_RATE_LIMIT_WINDOW_MS,
        DEFAULT_LOGIN_WINDOW_MS,
      ),
      maxRequests: parsePositiveInt(
        process.env.LOGIN_RATE_LIMIT_MAX,
        DEFAULT_LOGIN_MAX_REQUESTS,
      ),
      message:
        "Demasiados intentos de inicio de sesión desde esta dirección. Inténtalo de nuevo más tarde.",
    });
  const loginCallsignLimiter =
    deps.loginCallsignLimiter ??
    createFailureRateLimiter({
      windowMs: parsePositiveInt(
        process.env.LOGIN_CALLSIGN_WINDOW_MS,
        DEFAULT_LOGIN_CALLSIGN_WINDOW_MS,
      ),
      maxFailures: parsePositiveInt(
        process.env.LOGIN_CALLSIGN_MAX_FAILURES,
        DEFAULT_LOGIN_CALLSIGN_MAX_FAILURES,
      ),
    });
  const router = Router();

  // POST /api/auth/register
  router.post("/register", registerRateLimiter.middleware, async (req, res) => {
    try {
      const { callsign, password, email, isRelay = false } = req.body as {
        callsign: string;
        password: string;
        email?: string;
        isRelay?: boolean;
      };

      if (!callsign || !password) {
        res.status(400).json({ error: "Indicativo y contraseña son obligatorios" });
        return;
      }
      const trimmed = callsign.trim();
      if (trimmed.length === 0 || trimmed.length > 20) {
        res.status(400).json({ error: "Indicativo inválido (máx 20 caracteres)" });
        return;
      }
      if (password.length < 4) {
        res.status(400).json({ error: "Contraseña demasiado corta (mín 4 caracteres)" });
        return;
      }
      const normalizedEmail = normalizeOptionalEmail(email);
      if (!normalizedEmail.valid) {
        res.status(400).json({ error: "El correo electrónico no tiene un formato válido" });
        return;
      }

      const upper = trimmed.toUpperCase();
      const existing = await repo.findByCallsign(upper);
      if (existing) {
        res.status(409).json({ error: `El indicativo "${upper}" ya está registrado` });
        return;
      }

      // First user registered becomes admin and is auto-approved
      const adminCount = await repo.countAdmins();
      const isFirstAdmin = adminCount === 0;
      const newStatus = isFirstAdmin ? "active" : "pending";
      const newRole = isFirstAdmin ? "admin" : "user";
      const relayFlag = Boolean(isRelay);
      const registeredAt = new Date();

      const passwordHash = await hashPassword(password);
      await repo.createUser({
        callsign: upper,
        email: normalizedEmail.email,
        passwordHash,
        isRelay: relayFlag,
        active: isFirstAdmin,
        status: newStatus,
        role: newRole,
      });

      if (isFirstAdmin) {
        const token = createSession(upper, relayFlag, "admin");
        res.json({ token, callsign: upper, isRelay: relayFlag, role: "admin" });
      } else {
        // Fire-and-forget: registration must never fail or block on email delivery
        void Promise.resolve()
          .then(() =>
            notifyAdmin({
              callsign: upper,
              isRelay: relayFlag,
              email: normalizedEmail.email,
              registeredAt,
            }),
          )
          .catch((err) => {
            log.error(
              { err, callsign: upper },
              "Error inesperado al disparar notificación de registro al administrador",
            );
          });

        res.status(202).json({
          pending: true,
          callsign: upper,
          message: "Registro recibido. Pendiente de aprobación por el administrador.",
        });
      }
    } catch {
      res.status(500).json({ error: "Error interno del servidor" });
    }
  });

  // POST /api/auth/login
  router.post("/login", loginRateLimiter.middleware, async (req, res) => {
    try {
      const { callsign, password } = req.body as { callsign: string; password: string };

      if (!callsign || !password) {
        res.status(400).json({ error: "Indicativo y contraseña son obligatorios" });
        return;
      }

      const upper = callsign.trim().toUpperCase();
      const callsignLimit = loginCallsignLimiter.isBlocked(upper);
      if (!callsignLimit.allowed) {
        res.setHeader("Retry-After", String(callsignLimit.retryAfterSeconds));
        log.warn?.(
          { callsign: upper, retryAfterSeconds: callsignLimit.retryAfterSeconds },
          "Inicio de sesión bloqueado temporalmente por intentos fallidos repetidos para el indicativo",
        );
        res.status(429).json({
          error:
            "Demasiados intentos fallidos para este indicativo. Inténtalo de nuevo más tarde.",
          retryAfterSeconds: callsignLimit.retryAfterSeconds,
        });
        return;
      }

      const user = await repo.findByCallsign(upper);

      if (!user) {
        loginCallsignLimiter.recordFailure(upper);
        res.status(401).json({ error: "Indicativo o contraseña incorrectos" });
        return;
      }

      const ok = await verifyPassword(password, user.passwordHash);
      if (!ok) {
        loginCallsignLimiter.recordFailure(upper);
        res.status(401).json({ error: "Indicativo o contraseña incorrectos" });
        return;
      }

      loginCallsignLimiter.clearKey(upper);

      if (user.status === "pending") {
        res.status(403).json({ error: "Registro pendiente de aprobación por el administrador." });
        return;
      }
      if (user.status === "inactive") {
        res.status(403).json({ error: "Cuenta desactivada. Contacta al administrador." });
        return;
      }

      await repo.touchLastLogin(user.id);

      const role = (user.role === "admin" ? "admin" : user.role === "relay_operator" ? "relay_operator" : "user") as "admin" | "user" | "relay_operator";
      const effectiveIsAdmin = user.isAdmin || role === "admin";
      const token = createSession(user.callsign, user.isRelay, role, user.relayCallsign ?? undefined, effectiveIsAdmin);
      res.json({ token, callsign: user.callsign, isRelay: user.isRelay, role, isAdmin: effectiveIsAdmin, relayCallsign: user.relayCallsign ?? null });
    } catch {
      res.status(500).json({ error: "Error interno del servidor" });
    }
  });

  return router;
}

export default createAuthRouter();
