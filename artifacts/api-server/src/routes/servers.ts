/**
 * /api/servers  — public read
 * /api/admin/servers — admin CRUD (mounted via adminRouter)
 */
import { Router } from "express";
import { db, serversTable } from "@workspace/db";
import { eq, asc } from "drizzle-orm";
import {
  CreateAdminServerBody,
  DeleteAdminServerParams,
  DeleteAdminServerResponse,
  ListAdminServersResponse,
  ListAdminServersResponseItem,
  ListServersResponse,
  UpdateAdminServerBody,
  UpdateAdminServerParams,
  UpdateAdminServerResponse,
} from "@workspace/api-zod";
import { requireAdmin } from "../lib/adminMiddleware";
import { buildDefaultPasswordUpdate, toServerInfo } from "../lib/server-password";

// ── Public router ─────────────────────────────────────────────────────────────
export const publicServersRouter = Router();

// GET /api/servers — returns active servers ordered by sortOrder
publicServersRouter.get("/servers", async (_req, res): Promise<void> => {
  try {
    const rows = await db
      .select()
      .from(serversTable)
      .where(eq(serversTable.isActive, true))
      .orderBy(asc(serversTable.sortOrder), asc(serversTable.id));
    // The public server directory must not disclose connection passwords.
    res.setHeader("Cache-Control", "no-store");
    res.json(ListServersResponse.parse(rows.map(toServerInfo)));
  } catch {
    res.status(500).json({ error: "Error interno" });
  }
});

// ── Admin router ──────────────────────────────────────────────────────────────
export const adminServersRouter = Router();
adminServersRouter.use(requireAdmin);

// GET /api/admin/servers — all servers including inactive
adminServersRouter.get("/servers", async (_req, res): Promise<void> => {
  try {
    const rows = await db
      .select()
      .from(serversTable)
      .orderBy(asc(serversTable.sortOrder), asc(serversTable.id));
    res.setHeader("Cache-Control", "no-store");
    res.json(ListAdminServersResponse.parse(rows.map(toServerInfo)));
  } catch {
    res.status(500).json({ error: "Error interno" });
  }
});

// POST /api/admin/servers — create
adminServersRouter.post("/servers", async (req, res): Promise<void> => {
  const parsed = CreateAdminServerBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Datos de servidor no válidos" });
    return;
  }

  try {
    const input = parsed.data;
    const [row] = await db.insert(serversTable).values({
      label:           input.label.trim(),
      description:     (input.description ?? "").trim(),
      mode:            input.mode ?? "remote",
      host:            input.host?.trim() || null,
      port:            input.port ? Number(input.port) : null,
      defaultPassword: typeof input.defaultPassword === "string" ? input.defaultPassword.trim() || null : null,
      rooms:           normalizeRooms(input.rooms),
      isActive:        input.isActive !== false,
      sortOrder:       input.sortOrder ?? 0,
    }).returning();
    res.setHeader("Cache-Control", "no-store");
    res.status(201).json(ListAdminServersResponseItem.parse(toServerInfo(row)));
  } catch {
    res.status(500).json({ error: "Error interno" });
  }
});

// PUT /api/admin/servers/:id — update
adminServersRouter.put("/servers/:id", async (req, res): Promise<void> => {
  const params = UpdateAdminServerParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Identificador no válido" });
    return;
  }
  const parsed = UpdateAdminServerBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Datos de servidor no válidos" });
    return;
  }

  try {
    const input = parsed.data;
    const [row] = await db
      .update(serversTable)
      .set({
        label:           input.label.trim(),
        description:     (input.description ?? "").trim(),
        mode:            input.mode ?? "remote",
        host:            input.host?.trim() || null,
        port:            input.port ? Number(input.port) : null,
        ...buildDefaultPasswordUpdate(input.defaultPassword, input.clearDefaultPassword),
        rooms:           normalizeRooms(input.rooms),
        isActive:        input.isActive !== false,
        sortOrder:       input.sortOrder ?? 0,
      })
      .where(eq(serversTable.id, params.data.id))
      .returning();
    if (!row) {
      res.status(404).json({ error: "Servidor no encontrado" });
      return;
    }
    res.setHeader("Cache-Control", "no-store");
    res.json(UpdateAdminServerResponse.parse(toServerInfo(row)));
  } catch {
    res.status(500).json({ error: "Error interno" });
  }
});

// DELETE /api/admin/servers/:id
adminServersRouter.delete("/servers/:id", async (req, res): Promise<void> => {
  const params = DeleteAdminServerParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Identificador no válido" });
    return;
  }
  try {
    await db.delete(serversTable).where(eq(serversTable.id, params.data.id));
    res.json(DeleteAdminServerResponse.parse({ ok: true }));
  } catch {
    res.status(500).json({ error: "Error interno" });
  }
});

// ── helpers ───────────────────────────────────────────────────────────────────
function normalizeRooms(rooms: unknown): string {
  if (Array.isArray(rooms)) return rooms.map((r) => String(r).trim()).filter(Boolean).join(",");
  if (typeof rooms === "string") return rooms.split(",").map((r) => r.trim()).filter(Boolean).join(",");
  return "";
}
