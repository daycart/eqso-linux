import type { EqsoServerInfo } from "@workspace/api-zod";

export interface ServerRecordForClient {
  id: number;
  label: string;
  description: string;
  mode: string;
  host: string | null;
  port: number | null;
  defaultPassword: string | null;
  rooms: string;
  isActive: boolean;
  sortOrder: number;
}

export function toServerInfo(row: ServerRecordForClient): EqsoServerInfo {
  return {
    id: String(row.id),
    label: row.label,
    description: row.description,
    mode: row.mode as EqsoServerInfo["mode"],
    host: row.host,
    port: row.port,
    defaultRooms: row.rooms ? row.rooms.split(",").map((room) => room.trim()).filter(Boolean) : [],
    isActive: row.isActive,
    sortOrder: row.sortOrder,
    hasPassword: Boolean(row.defaultPassword),
  };
}

export function buildDefaultPasswordUpdate(
  newPassword: unknown,
  clearPassword: unknown,
): { defaultPassword?: string | null } {
  if (typeof newPassword === "string" && newPassword.trim()) {
    return { defaultPassword: newPassword.trim() };
  }
  if (clearPassword === true) {
    return { defaultPassword: null };
  }
  return {};
}
