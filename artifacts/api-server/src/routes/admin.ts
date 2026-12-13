import { Router } from "express";
import express from "express";
import { db, usersTable, relayConnectionsTable } from "@workspace/db";
import { eq, ne } from "drizzle-orm";
import { requireAdmin } from "../lib/adminMiddleware";
import { hashPassword } from "../lib/auth";
import { logger } from "../lib/logger";
import {
  getEmailHistory,
  getMailerConfigStatus,
  normalizeOptionalEmail,
  notifyUserStatusChange,
  sendAdminTestEmail,
  type MailSendResult,
  type UserStatusEmailInput,
} from "../lib/mailer";
import { roomManager } from "../eqso/room-manager";

export interface AdminLifecycleUser {
  id: number;
  callsign: string;
  email: string | null;
  status: string;
}

export interface AdminUserLifecycleRepo {
  findById: (id: number) => Promise<AdminLifecycleUser | null>;
  updateStatus: (id: number, status: "active" | "inactive" | "pending") => Promise<void>;
  updateEmail?: (id: number, email: string | null) => Promise<void>;
  deleteById: (id: number) => Promise<void>;
}

const defaultAdminUserLifecycleRepo: AdminUserLifecycleRepo = {
  async findById(id: number) {
    const [user] = await db
      .select({
        id: usersTable.id,
        callsign: usersTable.callsign,
        email: usersTable.email,
        status: usersTable.status,
      })
      .from(usersTable)
      .where(eq(usersTable.id, id))
      .limit(1);
    return user ?? null;
  },
  async updateStatus(id: number, status: "active" | "inactive" | "pending") {
    await db
      .update(usersTable)
      .set({ status, active: status === "active" })
      .where(eq(usersTable.id, id));
  },
  async updateEmail(id: number, email: string | null) {
    await db
      .update(usersTable)
      .set({ email })
      .where(eq(usersTable.id, id));
  },
  async deleteById(id: number) {
    await db.delete(usersTable).where(eq(usersTable.id, id));
  },
};

export interface AdminUserLifecycleDeps {
  repo?: AdminUserLifecycleRepo;
  notifyUser?: (input: UserStatusEmailInput) => Promise<MailSendResult>;
  logger?: { error: (obj: Record<string, unknown>, msg: string) => void };
}

export function createAdminUserLifecycleRouter(deps: AdminUserLifecycleDeps = {}): Router {
  const repo = deps.repo ?? defaultAdminUserLifecycleRepo;
  const notifyUser = deps.notifyUser ?? ((input) => notifyUserStatusChange(input));
  const log = deps.logger ?? logger;
  const subRouter = Router();

  function triggerPendingDecisionEmail(
    user: AdminLifecycleUser,
    nextStatus: "active" | "inactive",
    reason?: string | null,
  ) {
    if (user.status !== "pending" || !user.email) return;
    void Promise.resolve()
      .then(() =>
        notifyUser({
          callsign: user.callsign,
          email: user.email,
          status: nextStatus,
          ...(nextStatus === "inactive" && reason ? { reason } : {}),
        }),
      )
      .catch((err) => {
        log.error(
          { err, callsign: user.callsign, status: nextStatus },
          "Error inesperado al disparar notificación de estado al usuario",
        );
      });
  }

  // PATCH /api/admin/users/:id/status — approve / reject / activate / deactivate
  subRouter.patch("/users/:id/status", async (req, res) => {
    try {
      const id = Number(req.params.id);
      const { status, reason } = req.body as { status: string; reason?: string };

      if (!["active", "inactive", "pending"].includes(status)) {
        res.status(400).json({ error: "Estado inválido (active | inactive | pending)" });
        return;
      }

      const cleanReason =
        typeof reason === "string"
          ? reason.replace(/\s+/g, " ").trim().slice(0, 500) || null
          : null;

      const user = await repo.findById(id);
      if (!user) {
        res.status(404).json({ error: "Usuario no encontrado" });
        return;
      }
      const userBeforeUpdate: AdminLifecycleUser = { ...user };

      await repo.updateStatus(id, status as "active" | "inactive" | "pending");

      if (status === "active" || status === "inactive") {
        triggerPendingDecisionEmail(userBeforeUpdate, status, cleanReason);
      }

      res.json({ id, status });
    } catch {
      res.status(500).json({ error: "Error interno del servidor" });
    }
  });

  // PATCH /api/admin/users/:id/email — update or clear user email
  subRouter.patch("/users/:id/email", async (req, res) => {
    try {
      const id = Number(req.params.id);
      const { email } = req.body as { email?: string | null };
      const normalized = normalizeOptionalEmail(email);
      if (!normalized.valid) {
        res.status(400).json({ error: "El correo electrónico no tiene un formato válido" });
        return;
      }

      const user = await repo.findById(id);
      if (!user) {
        res.status(404).json({ error: "Usuario no encontrado" });
        return;
      }

      if (repo.updateEmail) {
        await repo.updateEmail(id, normalized.email);
      }
      res.json({ id, email: normalized.email });
    } catch {
      res.status(500).json({ error: "Error interno del servidor" });
    }
  });

  // DELETE /api/admin/users/:id — delete user (also notifies pending users of rejection)
  subRouter.delete("/users/:id", async (req, res) => {
    try {
      const id = Number(req.params.id);

      const user = await repo.findById(id);
      if (!user) {
        res.status(404).json({ error: "Usuario no encontrado" });
        return;
      }

      await repo.deleteById(id);
      triggerPendingDecisionEmail(user, "inactive");
      res.json({ deleted: true, callsign: user.callsign });
    } catch {
      res.status(500).json({ error: "Error interno del servidor" });
    }
  });

  return subRouter;
}
import { inactivityManager } from "../eqso/inactivity-manager";
import { moderationManager } from "../eqso/moderation-manager";
import { relayManager } from "../eqso/relay-manager";

const router = Router();
router.use(requireAdmin);

// GET /api/admin/users — all users, no passwords
router.get("/users", async (_req, res) => {
  try {
    const users = await db.select({
      id:            usersTable.id,
      callsign:      usersTable.callsign,
      email:         usersTable.email,
      isRelay:       usersTable.isRelay,
      status:        usersTable.status,
      role:          usersTable.role,
      isAdmin:       usersTable.isAdmin,
      relayCallsign: usersTable.relayCallsign,
      createdAt:     usersTable.createdAt,
      lastLogin:     usersTable.lastLogin,
    }).from(usersTable).orderBy(usersTable.callsign);
    res.json(users);
  } catch {
    res.status(500).json({ error: "Error interno del servidor" });
  }
});

// POST /api/admin/users — create user directly (active)
router.post("/users", async (req, res) => {
  try {
    const { callsign, password, isRelay = false, role = "user", relayCallsign } = req.body as {
      callsign: string;
      password: string;
      isRelay?: boolean;
      role?: string;
      relayCallsign?: string | null;
    };

    if (!callsign || !password) {
      res.status(400).json({ error: "Indicativo y contraseña son obligatorios" });
      return;
    }
    if (password.length < 4) {
      res.status(400).json({ error: "Contraseña mínimo 4 caracteres" });
      return;
    }
    const upper = callsign.trim().toUpperCase();
    if (!upper || upper.length > 20) {
      res.status(400).json({ error: "Indicativo inválido (máx 20 caracteres)" });
      return;
    }

    const validRoles = ["admin", "user", "relay_operator"] as const;
    const newRole: "admin" | "user" | "relay_operator" = validRoles.includes(role as typeof validRoles[number])
      ? (role as typeof validRoles[number])
      : "user";

    const normalizedRelayCallsign =
      newRole === "relay_operator" && relayCallsign
        ? relayCallsign.trim().toUpperCase() || null
        : null;

    const existing = await db.select().from(usersTable).where(eq(usersTable.callsign, upper)).limit(1);
    if (existing.length > 0) {
      res.status(409).json({ error: `El indicativo "${upper}" ya existe` });
      return;
    }

    const passwordHash = await hashPassword(password);
    await db.insert(usersTable).values({
      callsign: upper,
      passwordHash,
      isRelay: Boolean(isRelay),
      active: true,
      status: "active",
      role: newRole,
      relayCallsign: normalizedRelayCallsign,
    });

    res.json({ callsign: upper, isRelay: Boolean(isRelay), status: "active", role: newRole, relayCallsign: normalizedRelayCallsign });
  } catch {
    res.status(500).json({ error: "Error interno del servidor" });
  }
});

// PATCH /api/admin/users/:id/status & DELETE /api/admin/users/:id
router.use(createAdminUserLifecycleRouter());

// PATCH /api/admin/users/:id/relay — toggle radio-relay flag
router.patch("/users/:id/relay", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { isRelay } = req.body as { isRelay: boolean };

    if (typeof isRelay !== "boolean") {
      res.status(400).json({ error: "isRelay debe ser true o false" });
      return;
    }

    const [user] = await db.select().from(usersTable).where(eq(usersTable.id, id)).limit(1);
    if (!user) {
      res.status(404).json({ error: "Usuario no encontrado" });
      return;
    }

    await db.update(usersTable).set({ isRelay }).where(eq(usersTable.id, id));
    res.json({ id, isRelay });
  } catch {
    res.status(500).json({ error: "Error interno del servidor" });
  }
});

// PATCH /api/admin/users/:id/role — change role
router.patch("/users/:id/role", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { role } = req.body as { role: string };

    if (!["admin", "user", "relay_operator"].includes(role)) {
      res.status(400).json({ error: "Rol inválido (admin | user | relay_operator)" });
      return;
    }

    const [user] = await db.select().from(usersTable).where(eq(usersTable.id, id)).limit(1);
    if (!user) {
      res.status(404).json({ error: "Usuario no encontrado" });
      return;
    }

    await db.update(usersTable).set({ role }).where(eq(usersTable.id, id));
    res.json({ id, role });
  } catch {
    res.status(500).json({ error: "Error interno del servidor" });
  }
});

// PATCH /api/admin/users/:id/isadmin — toggle global admin flag (independent of role)
router.patch("/users/:id/isadmin", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { isAdmin } = req.body as { isAdmin: boolean };

    if (typeof isAdmin !== "boolean") {
      res.status(400).json({ error: "isAdmin debe ser true o false" });
      return;
    }

    const [user] = await db.select().from(usersTable).where(eq(usersTable.id, id)).limit(1);
    if (!user) {
      res.status(404).json({ error: "Usuario no encontrado" });
      return;
    }

    await db.update(usersTable).set({ isAdmin }).where(eq(usersTable.id, id));
    res.json({ id, isAdmin });
  } catch {
    res.status(500).json({ error: "Error interno del servidor" });
  }
});

// PATCH /api/admin/users/:id/relay-callsign — set relay callsign for relay_operator
router.patch("/users/:id/relay-callsign", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { relayCallsign } = req.body as { relayCallsign: string | null };

    const [user] = await db.select().from(usersTable).where(eq(usersTable.id, id)).limit(1);
    if (!user) {
      res.status(404).json({ error: "Usuario no encontrado" });
      return;
    }

    const val = relayCallsign ? relayCallsign.trim().toUpperCase() : null;
    await db.update(usersTable).set({ relayCallsign: val }).where(eq(usersTable.id, id));
    res.json({ id, relayCallsign: val });
  } catch {
    res.status(500).json({ error: "Error interno del servidor" });
  }
});

// PATCH /api/admin/users/:id/password — reset password
router.patch("/users/:id/password", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { password } = req.body as { password: string };

    if (!password || password.length < 4) {
      res.status(400).json({ error: "Contraseña mínimo 4 caracteres" });
      return;
    }

    const [user] = await db.select().from(usersTable).where(eq(usersTable.id, id)).limit(1);
    if (!user) {
      res.status(404).json({ error: "Usuario no encontrado" });
      return;
    }

    const passwordHash = await hashPassword(password);
    await db.update(usersTable).set({ passwordHash }).where(eq(usersTable.id, id));
    res.json({ updated: true });
  } catch {
    res.status(500).json({ error: "Error interno del servidor" });
  }
});

// GET /api/admin/server/status — live server stats (includes mutes and bans)
router.get("/server/status", (_req, res) => {
  const status = roomManager.getServerStatus();
  res.json({
    ...status,
    mutes: moderationManager.getMutes(),
    bans:  moderationManager.getBans(),
  });
});

// POST /api/admin/server/enable
router.post("/server/enable", (_req, res) => {
  roomManager.enable();
  res.json({ enabled: true });
});

// POST /api/admin/server/disable
router.post("/server/disable", (_req, res) => {
  roomManager.disable();
  res.json({ enabled: false });
});

// ── Inactivity management ──────────────────────────────────────────────────────

// GET /api/admin/inactivity — get current config
router.get("/inactivity", (_req, res) => {
  res.json(inactivityManager.getConfig());
});

// PATCH /api/admin/inactivity — update config (enabled, timeoutMinutes)
router.patch("/inactivity", (req, res) => {
  const { enabled, timeoutMinutes } = req.body as { enabled?: boolean; timeoutMinutes?: number };
  if (enabled !== undefined) inactivityManager.setEnabled(Boolean(enabled));
  if (timeoutMinutes !== undefined) inactivityManager.setTimeoutMinutes(Number(timeoutMinutes));
  res.json(inactivityManager.getConfig());
});

// POST /api/admin/inactivity/trigger — manually play the announcement in a room
router.post("/inactivity/trigger", async (req, res) => {
  const { room } = req.body as { room?: string };
  const rooms = roomManager.getRooms();
  const target = room ?? rooms[0];
  if (!target) {
    res.status(400).json({ error: "No hay salas activas" });
    return;
  }
  const members = roomManager.getRoomMembers(target);
  try {
    await inactivityManager.trigger(target);
    res.json({ ok: true, room: target, members: members.length });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

// POST /api/admin/diagnostic/gsm-replay?room=... — replay raw 198-byte GSM packets
router.post(
  "/diagnostic/gsm-replay",
  express.raw({ type: ["audio/gsm", "application/octet-stream"], limit: "2mb" }),
  async (req, res) => {
    const room = typeof req.query.room === "string" ? req.query.room.trim() : "";
    if (!room) {
      res.status(400).json({ error: "Indica la sala de destino" });
      return;
    }
    if (!roomManager.getRooms().includes(room)) {
      res.status(404).json({ error: `La sala "${room}" no está activa` });
      return;
    }
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      res.status(400).json({ error: "Selecciona un archivo GSM válido" });
      return;
    }

    const members = roomManager.getRoomMembers(room);
    try {
      const packets = await inactivityManager.replayRawGsm(room, req.body as Buffer);
      res.json({ ok: true, room, members: members.length, packets });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
  }
);

// ── Moderación — Mutes ────────────────────────────────────────────────────────

// POST /api/admin/moderation/mute — silenciar indicativo
// Body: { callsign: string, durationMs: number | null }  (null = permanente)
router.post("/moderation/mute", (req, res) => {
  const { callsign, durationMs } = req.body as { callsign?: string; durationMs?: number | null };
  if (!callsign) { res.status(400).json({ error: "Falta callsign" }); return; }
  moderationManager.mute(callsign, durationMs ?? null);
  res.json({ ok: true });
});

// DELETE /api/admin/moderation/mute/:callsign — quitar silencio
router.delete("/moderation/mute/:callsign", (req, res) => {
  moderationManager.unmute(req.params["callsign"]);
  res.json({ ok: true });
});

// ── Moderación — Bans ─────────────────────────────────────────────────────────

// POST /api/admin/moderation/ban — banear indicativo
// Body: { callsign: string, reason?: string }
router.post("/moderation/ban", async (req, res) => {
  const { callsign, reason } = req.body as { callsign?: string; reason?: string };
  if (!callsign) { res.status(400).json({ error: "Falta callsign" }); return; }
  try {
    await moderationManager.ban(callsign, reason ?? "", "admin");
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

// DELETE /api/admin/moderation/ban/:callsign — desbanear indicativo
router.delete("/moderation/ban/:callsign", async (req, res) => {
  try {
    await moderationManager.unban(req.params["callsign"]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

// ── Moderación — Kick ─────────────────────────────────────────────────────────

// POST /api/admin/moderation/kick/:clientId — expulsar cliente conectado
router.post("/moderation/kick/:clientId", (req, res) => {
  moderationManager.kickClient(req.params["clientId"]);
  res.json({ ok: true });
});

// ── Radioenlaces (relay connections) ──────────────────────────────────────────

// GET /api/admin/relays — list all relays with live status
router.get("/relays", async (_req, res) => {
  try {
    const rows = await db.select().from(relayConnectionsTable).orderBy(relayConnectionsTable.id);
    const liveStatus = relayManager.getStatus();
    const statusMap = new Map(liveStatus.map(s => [s.id, s]));
    const result = rows.map(r => ({
      id:          r.id,
      label:       r.label,
      callsign:    r.callsign,
      server:      r.server,
      port:        r.port,
      localRoom:   r.localRoom,
      remoteRoom:  r.remoteRoom,
      password:    r.password,
      enabled:     r.enabled,
      createdAt:   r.createdAt,
      status:      statusMap.get(r.id)?.status      ?? "disconnected",
      remoteUsers: statusMap.get(r.id)?.remoteUsers ?? [],
      rxPackets:   statusMap.get(r.id)?.rxPackets   ?? 0,
      txPackets:   statusMap.get(r.id)?.txPackets   ?? 0,
    }));
    res.json(result);
  } catch {
    res.status(500).json({ error: "Error interno del servidor" });
  }
});

// POST /api/admin/relays — create relay connection
router.post("/relays", async (req, res) => {
  try {
    const { label, callsign, server, port = 2171, localRoom = "CB", remoteRoom = "CB", password = "", enabled = false } =
      req.body as {
        label: string; callsign: string; server: string; port?: number;
        localRoom?: string; remoteRoom?: string; password?: string; enabled?: boolean;
      };
    if (!label?.trim())    { res.status(400).json({ error: "Nombre obligatorio" }); return; }
    if (!callsign?.trim()) { res.status(400).json({ error: "Indicativo obligatorio" }); return; }
    if (!server?.trim())   { res.status(400).json({ error: "Servidor obligatorio" }); return; }

    const [row] = await db.insert(relayConnectionsTable).values({
      label: label.trim(),
      callsign: callsign.trim().toUpperCase(),
      server: server.trim(),
      port: Number(port) || 2171,
      localRoom: (localRoom ?? "CB").trim().toUpperCase(),
      remoteRoom: (remoteRoom ?? "CB").trim().toUpperCase(),
      password: (password ?? "").trim(),
      enabled: Boolean(enabled),
    }).returning();
    await relayManager.reloadRelay(row.id);
    res.json(row);
  } catch {
    res.status(500).json({ error: "Error interno del servidor" });
  }
});

// PUT /api/admin/relays/:id — update relay connection
router.put("/relays/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { label, callsign, server, port, localRoom, remoteRoom, password, enabled } =
      req.body as {
        label?: string; callsign?: string; server?: string; port?: number;
        localRoom?: string; remoteRoom?: string; password?: string; enabled?: boolean;
      };

    const [existing] = await db.select().from(relayConnectionsTable).where(eq(relayConnectionsTable.id, id)).limit(1);
    if (!existing) { res.status(404).json({ error: "Radioenlace no encontrado" }); return; }

    const updates: Partial<typeof relayConnectionsTable.$inferInsert> = {};
    if (label     !== undefined) updates.label      = label.trim();
    if (callsign  !== undefined) updates.callsign   = callsign.trim().toUpperCase();
    if (server    !== undefined) updates.server     = server.trim();
    if (port      !== undefined) updates.port       = Number(port) || 2171;
    if (localRoom !== undefined) updates.localRoom  = localRoom.trim().toUpperCase();
    if (remoteRoom!== undefined) updates.remoteRoom = remoteRoom.trim().toUpperCase();
    if (password  !== undefined) updates.password   = password.trim();
    if (enabled   !== undefined) updates.enabled    = Boolean(enabled);

    const [updated] = await db.update(relayConnectionsTable).set(updates).where(eq(relayConnectionsTable.id, id)).returning();
    await relayManager.reloadRelay(id);
    res.json(updated);
  } catch {
    res.status(500).json({ error: "Error interno del servidor" });
  }
});

// DELETE /api/admin/relays/:id — delete relay connection
router.delete("/relays/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [existing] = await db.select().from(relayConnectionsTable).where(eq(relayConnectionsTable.id, id)).limit(1);
    if (!existing) { res.status(404).json({ error: "Radioenlace no encontrado" }); return; }
    relayManager.deleteRelay(id);
    await db.delete(relayConnectionsTable).where(eq(relayConnectionsTable.id, id));
    res.json({ deleted: true, label: existing.label });
  } catch {
    res.status(500).json({ error: "Error interno del servidor" });
  }
});

// POST /api/admin/relays/:id/start — enable and connect
router.post("/relays/:id/start", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [existing] = await db.select().from(relayConnectionsTable).where(eq(relayConnectionsTable.id, id)).limit(1);
    if (!existing) { res.status(404).json({ error: "Radioenlace no encontrado" }); return; }
    await db.update(relayConnectionsTable).set({ enabled: true }).where(eq(relayConnectionsTable.id, id));
    await relayManager.reloadRelay(id);
    res.json({ ok: true, id, enabled: true });
  } catch {
    res.status(500).json({ error: "Error interno del servidor" });
  }
});

// POST /api/admin/relays/:id/stop — disable and disconnect
router.post("/relays/:id/stop", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [existing] = await db.select().from(relayConnectionsTable).where(eq(relayConnectionsTable.id, id)).limit(1);
    if (!existing) { res.status(404).json({ error: "Radioenlace no encontrado" }); return; }
    await db.update(relayConnectionsTable).set({ enabled: false }).where(eq(relayConnectionsTable.id, id));
    await relayManager.reloadRelay(id);
    res.json({ ok: true, id, enabled: false });
  } catch {
    res.status(500).json({ error: "Error interno del servidor" });
  }
});

// POST /api/admin/inactivity/audio — upload WAV file (raw body, Content-Type: audio/wav)
router.post(
  "/inactivity/audio",
  express.raw({ type: ["audio/wav", "audio/wave", "application/octet-stream"], limit: "20mb" }),
  async (req, res) => {
    try {
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        res.status(400).json({ error: "Cuerpo vacío o tipo incorrecto" });
        return;
      }
      await inactivityManager.saveAudioFile(req.body as Buffer);
      res.json({ ok: true, bytes: (req.body as Buffer).length });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  }
);

// ── Notificaciones por email al administrador ─────────────────────────────────

// GET /api/admin/email/status — sanitized SMTP configuration status
router.get("/email/status", (_req, res) => {
  res.json(getMailerConfigStatus());
});

// GET /api/admin/email/history — recent email delivery attempts (sanitized, newest first)
router.get("/email/history", (req, res) => {
  const rawLimit = typeof req.query.limit === "string" ? Number.parseInt(req.query.limit, 10) : 30;
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 50) : 30;
  res.json({ entries: getEmailHistory(limit) });
});

// POST /api/admin/email/test — send a test notification email to ADMIN_NOTIFY_EMAIL
router.post("/email/test", async (_req, res) => {
  const result = await sendAdminTestEmail();
  if (!result.ok) {
    const statusCode = result.missing && result.missing.length > 0 ? 400 : 502;
    res.status(statusCode).json(result);
    return;
  }
  res.json(result);
});

export default router;
