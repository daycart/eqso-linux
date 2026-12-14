import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "./LoginPanel";
import { ServersPanel } from "./ServersPanel";
import { ServerMonitor } from "./ServerMonitor";
import { RelaysPanel } from "./RelaysPanel";
import { RelayTokensPanel } from "./RelayTokensPanel";

import { BulletinPanel } from "./BulletinPanel";

interface AdminUser {
  id: number;
  callsign: string;
  email: string | null;
  isRelay: boolean;
  status: string;
  role: string;
  isAdmin: boolean;
  relayCallsign: string | null;
  createdAt: string;
  lastLogin: string | null;
}

interface EmailConfigStatus {
  configured: boolean;
  missing: string[];
  host: string | null;
  port: number;
  secure: boolean;
  hasAuth: boolean;
  from: string | null;
  adminEmail: string | null;
  adminPanelUrl: string;
}

interface EmailHistoryEntry {
  id: number;
  timestamp: string;
  kind: "admin_new_registration" | "admin_test" | "user_approved" | "user_rejected";
  callsign: string | null;
  to: string | null;
  outcome: "sent" | "failed" | "skipped";
  messageId?: string;
  error?: string;
}

const EMAIL_KIND_LABEL: Record<EmailHistoryEntry["kind"], string> = {
  admin_new_registration: "Registro pendiente",
  admin_test: "Prueba SMTP",
  user_approved: "Cuenta aprobada",
  user_rejected: "Cuenta rechazada",
};

const EMAIL_OUTCOME_STYLE: Record<EmailHistoryEntry["outcome"], { label: string; cls: string }> = {
  sent: { label: "Enviado", cls: "bg-green-950 text-green-300 border-green-800" },
  failed: { label: "Error", cls: "bg-red-950 text-red-300 border-red-800" },
  skipped: { label: "Omitido", cls: "bg-yellow-950 text-yellow-300 border-yellow-800" },
};

interface AdminPanelProps {
  token: string;
  initialFilter?: "all" | "pending" | "active" | "inactive";
  onClose: () => void;
}

const STATUS_LABEL: Record<string, string> = {
  pending:  "Pendiente",
  active:   "Activo",
  inactive: "Inactivo",
};

const STATUS_COLOR: Record<string, string> = {
  pending:  "bg-yellow-900 text-yellow-300 border-yellow-700",
  active:   "bg-green-900 text-green-300 border-green-700",
  inactive: "bg-gray-800 text-gray-400 border-gray-700",
};

function fmtDate(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("es-ES", {
    day: "2-digit", month: "2-digit", year: "2-digit",
    hour: "2-digit", minute: "2-digit",
  });
}

function authHeaders(token: string) {
  return { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
}

export function AdminPanel({ token, initialFilter = "all", onClose }: AdminPanelProps) {
  const [activeSection, setActiveSection] = useState<"usuarios" | "tokens" | "servidores" | "radioenlaces" | "monitor" | "inactividad" | "boletines">("usuarios");
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionId, setActionId] = useState<number | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({
    callsign: "", password: "", isRelay: false, role: "user", relayCallsign: "",
  });
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [filter, setFilter] = useState<"all" | "pending" | "active" | "inactive">(initialFilter);
  const [emailStatus, setEmailStatus] = useState<EmailConfigStatus | null>(null);
  const [emailHistory, setEmailHistory] = useState<EmailHistoryEntry[]>([]);
  const [showEmailHistory, setShowEmailHistory] = useState(false);
  const [testingEmail, setTestingEmail] = useState(false);
  const [emailFeedback, setEmailFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [editingEmailId, setEditingEmailId] = useState<number | null>(null);
  const [emailDraft, setEmailDraft] = useState("");
  const [emailDraftError, setEmailDraftError] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<number | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [resetId, setResetId] = useState<number | null>(null);
  const [resetPw, setResetPw] = useState("");
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);
  const [editRelayCs, setEditRelayCs] = useState<number | null>(null);
  const [editRelayCsVal, setEditRelayCsVal] = useState("");
  const [editRelayCsErr, setEditRelayCsErr] = useState<string | null>(null);
  const [savingRelayCs, setSavingRelayCs] = useState(false);

  // Inactivity section state
  const [inactConfig, setInactConfig] = useState<{
    enabled: boolean; timeoutMinutes: number; audioExists: boolean;
  } | null>(null);
  const [inactTimeout, setInactTimeout] = useState("10");
  const [inactUploading, setInactUploading] = useState(false);
  const [inactTriggerRoom, setInactTriggerRoom] = useState("");
  const [inactMsg, setInactMsg] = useState<string | null>(null);
  const [gsmReplayFile, setGsmReplayFile] = useState<File | null>(null);
  const [gsmReplaying, setGsmReplaying] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${getApiBase()}/api/admin/users`, {
        headers: authHeaders(token),
      });
      if (!res.ok) throw new Error((await res.json()).error ?? "Error");
      setUsers(await res.json());
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Error al cargar usuarios");
    } finally {
      setLoading(false);
    }
  }, [token]);

  const loadEmailStatus = useCallback(async () => {
    try {
      const res = await fetch(`${getApiBase()}/api/admin/email/status`, {
        headers: authHeaders(token),
      });
      if (!res.ok) return;
      setEmailStatus(await res.json());
    } catch {
      // Ignore transient status fetch failure
    }
  }, [token]);

  const loadEmailHistory = useCallback(async () => {
    try {
      const res = await fetch(`${getApiBase()}/api/admin/email/history?limit=25`, {
        headers: authHeaders(token),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { entries?: EmailHistoryEntry[] };
      setEmailHistory(Array.isArray(data.entries) ? data.entries : []);
    } catch {
      // Ignore transient history fetch failure
    }
  }, [token]);

  async function handleTestEmail() {
    setTestingEmail(true);
    setEmailFeedback(null);
    try {
      const res = await fetch(`${getApiBase()}/api/admin/email/test`, {
        method: "POST",
        headers: authHeaders(token),
      });
      const data = (await res.json()) as { ok?: boolean; to?: string; error?: string };
      if (!res.ok || !data.ok) {
        setEmailFeedback({ ok: false, text: data.error ?? "No se pudo enviar el correo de prueba." });
      } else {
        setEmailFeedback({ ok: true, text: `Correo de prueba enviado a ${data.to}.` });
      }
      await loadEmailHistory();
    } catch (e: unknown) {
      setEmailFeedback({
        ok: false,
        text: e instanceof Error ? e.message : "Error de red al probar el envío.",
      });
    } finally {
      setTestingEmail(false);
    }
  }

  useEffect(() => {
    load();
    loadEmailStatus();
    loadEmailHistory();
  }, [load, loadEmailStatus, loadEmailHistory]);

  async function setStatus(id: number, status: string, reason?: string) {
    setActionId(id);
    try {
      const payload: { status: string; reason?: string } = { status };
      if (reason && reason.trim()) {
        payload.reason = reason.trim();
      }
      const res = await fetch(`${getApiBase()}/api/admin/users/${id}/status`, {
        method: "PATCH",
        headers: authHeaders(token),
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error((await res.json()).error ?? "Error");
      if (rejectingId === id) {
        setRejectingId(null);
        setRejectReason("");
      }
      await load();
      await loadEmailHistory();
    } catch (e: unknown) {
      alert(e instanceof Error ? e.message : "Error");
    } finally {
      setActionId(null);
    }
  }

  async function saveEmail(id: number) {
    setActionId(id);
    setEmailDraftError(null);
    try {
      const res = await fetch(`${getApiBase()}/api/admin/users/${id}/email`, {
        method: "PATCH",
        headers: authHeaders(token),
        body: JSON.stringify({ email: emailDraft.trim() || null }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setEmailDraftError(data.error ?? "No se pudo guardar el correo");
        return;
      }
      setEditingEmailId(null);
      setEmailDraft("");
      await load();
    } catch {
      setEmailDraftError("Error de red al guardar el correo");
    } finally {
      setActionId(null);
    }
  }

  async function setRelay(id: number, isRelay: boolean) {
    setActionId(id);
    try {
      const res = await fetch(`${getApiBase()}/api/admin/users/${id}/relay`, {
        method: "PATCH",
        headers: authHeaders(token),
        body: JSON.stringify({ isRelay }),
      });
      if (!res.ok) throw new Error((await res.json()).error ?? "Error");
      await load();
    } catch (e: unknown) {
      alert(e instanceof Error ? e.message : "Error");
    } finally {
      setActionId(null);
    }
  }

  async function setRole(id: number, role: string) {
    setActionId(id);
    try {
      const res = await fetch(`${getApiBase()}/api/admin/users/${id}/role`, {
        method: "PATCH",
        headers: authHeaders(token),
        body: JSON.stringify({ role }),
      });
      if (!res.ok) throw new Error((await res.json()).error ?? "Error");
      await load();
    } catch (e: unknown) {
      alert(e instanceof Error ? e.message : "Error");
    } finally {
      setActionId(null);
    }
  }

  async function setGlobalAdmin(id: number, isAdmin: boolean) {
    setActionId(id);
    try {
      const res = await fetch(`${getApiBase()}/api/admin/users/${id}/isadmin`, {
        method: "PATCH",
        headers: authHeaders(token),
        body: JSON.stringify({ isAdmin }),
      });
      if (!res.ok) throw new Error((await res.json()).error ?? "Error");
      await load();
    } catch (e: unknown) {
      alert(e instanceof Error ? e.message : "Error");
    } finally {
      setActionId(null);
    }
  }

  async function deleteUser(id: number, callsign: string) {
    if (!confirm(`Eliminar usuario "${callsign}"? Esta accion no se puede deshacer.`)) return;
    setActionId(id);
    try {
      const res = await fetch(`${getApiBase()}/api/admin/users/${id}`, {
        method: "DELETE",
        headers: authHeaders(token),
      });
      if (!res.ok) throw new Error((await res.json()).error ?? "Error");
      await load();
    } catch (e: unknown) {
      alert(e instanceof Error ? e.message : "Error");
    } finally {
      setActionId(null);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreateError(null);
    if (!createForm.callsign.trim() || !createForm.password) {
      setCreateError("Indicativo y contraseña son obligatorios");
      return;
    }
    setCreating(true);
    try {
      const res = await fetch(`${getApiBase()}/api/admin/users`, {
        method: "POST",
        headers: authHeaders(token),
        body: JSON.stringify({
          callsign: createForm.callsign.trim(),
          password: createForm.password,
          isRelay: createForm.isRelay,
          role: createForm.role,
          relayCallsign: createForm.role === "relay_operator" ? (createForm.relayCallsign.trim() || null) : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) { setCreateError(data.error ?? "Error"); return; }
      setShowCreate(false);
      setCreateForm({ callsign: "", password: "", isRelay: false, role: "user", relayCallsign: "" });
      await load();
    } catch {
      setCreateError("Error de conexion");
    } finally {
      setCreating(false);
    }
  }

  async function handleResetPw(id: number) {
    setResetError(null);
    if (resetPw.length < 4) { setResetError("Minimo 4 caracteres"); return; }
    setResetting(true);
    try {
      const res = await fetch(`${getApiBase()}/api/admin/users/${id}/password`, {
        method: "PATCH",
        headers: authHeaders(token),
        body: JSON.stringify({ password: resetPw }),
      });
      if (!res.ok) throw new Error((await res.json()).error ?? "Error");
      setResetId(null);
      setResetPw("");
    } catch (e: unknown) {
      setResetError(e instanceof Error ? e.message : "Error");
    } finally {
      setResetting(false);
    }
  }

  async function handleSaveRelayCs(id: number) {
    setEditRelayCsErr(null);
    setSavingRelayCs(true);
    try {
      const res = await fetch(`${getApiBase()}/api/admin/users/${id}/relay-callsign`, {
        method: "PATCH",
        headers: authHeaders(token),
        body: JSON.stringify({ relayCallsign: editRelayCsVal.trim() || null }),
      });
      if (!res.ok) throw new Error((await res.json()).error ?? "Error");
      setEditRelayCs(null);
      setEditRelayCsVal("");
      await load();
    } catch (e: unknown) {
      setEditRelayCsErr(e instanceof Error ? e.message : "Error");
    } finally {
      setSavingRelayCs(false);
    }
  }

  const pendingCount = users.filter(u => u.status === "pending").length;
  const filtered = filter === "all" ? users : users.filter(u => u.status === filter);

  // ── Inactivity helpers ───────────────────────────────────────────────────────

  async function loadInactConfig() {
    try {
      const res = await fetch(`${getApiBase()}/api/admin/inactivity`, { headers: authHeaders(token) });
      if (!res.ok) return;
      const cfg = await res.json();
      setInactConfig(cfg);
      setInactTimeout(String(cfg.timeoutMinutes));
    } catch {}
  }

  async function saveInactConfig(patch: { enabled?: boolean; timeoutMinutes?: number }) {
    setInactMsg(null);
    try {
      const res = await fetch(`${getApiBase()}/api/admin/inactivity`, {
        method: "PATCH",
        headers: authHeaders(token),
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error((await res.json()).error ?? "Error");
      const cfg = await res.json();
      setInactConfig(cfg);
      setInactMsg("Configuracion guardada.");
    } catch (e: unknown) {
      setInactMsg(e instanceof Error ? e.message : "Error");
    }
  }

  async function uploadInactAudio(file: File) {
    setInactMsg(null);
    setInactUploading(true);
    try {
      const buf = await file.arrayBuffer();
      const res = await fetch(`${getApiBase()}/api/admin/inactivity/audio`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "audio/wav" },
        body: buf,
      });
      if (!res.ok) throw new Error((await res.json()).error ?? "Error");
      setInactMsg(`Archivo subido correctamente (${Math.round(buf.byteLength / 1024)} KB).`);
      await loadInactConfig();
    } catch (e: unknown) {
      setInactMsg(e instanceof Error ? e.message : "Error al subir archivo");
    } finally {
      setInactUploading(false);
    }
  }

  async function triggerInact() {
    setInactMsg(null);
    try {
      const res = await fetch(`${getApiBase()}/api/admin/inactivity/trigger`, {
        method: "POST",
        headers: authHeaders(token),
        body: JSON.stringify({ room: inactTriggerRoom || undefined }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Error");
      if (json.members === 0) {
        setInactMsg(`AVISO: Sala "${json.room}" sin usuarios conectados. Nadie pudo escuchar el anuncio. Únete a la sala desde el panel principal antes de probar.`);
      } else {
        setInactMsg(`Anuncio reproducido en sala "${json.room}" para ${json.members} usuario(s).`);
      }
    } catch (e: unknown) {
      setInactMsg(e instanceof Error ? e.message : "Error");
    }
  }

  async function replayDiagnosticGsm() {
    if (!gsmReplayFile || !inactTriggerRoom.trim()) {
      setInactMsg("Selecciona el archivo .gsm e indica una sala activa.");
      return;
    }
    setInactMsg(null);
    setGsmReplaying(true);
    try {
      const buf = await gsmReplayFile.arrayBuffer();
      const room = encodeURIComponent(inactTriggerRoom.trim());
      const res = await fetch(`${getApiBase()}/api/admin/diagnostic/gsm-replay?room=${room}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "audio/gsm" },
        body: buf,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Error");
      setInactMsg(
        `Prueba GSM completada en "${json.room}": ${json.packets} paquetes enviados a ${json.members} usuario(s).`
      );
    } catch (e: unknown) {
      setInactMsg(e instanceof Error ? e.message : "Error al reproducir GSM");
    } finally {
      setGsmReplaying(false);
    }
  }

  return (
    <div className="flex flex-col flex-1 bg-gray-950 overflow-hidden">
      {/* Header */}
      <div className="border-b border-gray-800 px-6 py-4 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-gray-100">Panel de administracion</h2>
          <p className="text-xs text-gray-400 mt-0.5">Gestion del sistema eqsoweb</p>
        </div>
        <div className="flex items-center gap-3">
          {activeSection === "usuarios" && (
            <button
              onClick={() => setShowCreate(true)}
              className="bg-primary hover:brightness-110 text-primary-foreground text-sm font-semibold px-4 py-2 rounded-lg transition-all"
            >
              + Nuevo usuario
            </button>
          )}
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-200 text-sm px-3 py-2 rounded-lg hover:bg-gray-800 transition-colors"
          >
            Volver
          </button>
        </div>
      </div>

      {/* Section tabs */}
      <div className="flex gap-1 px-6 pt-4 border-b border-gray-800 pb-0 overflow-x-auto">
        {(["usuarios", "tokens", "servidores", "radioenlaces", "monitor", "inactividad", "boletines"] as const).map((sec) => (
          <button
            key={sec}
            onClick={() => {
              setActiveSection(sec);
              if (sec === "inactividad") loadInactConfig();
            }}
            className={`px-4 py-2 text-sm font-medium rounded-t-lg transition-colors capitalize ${
              activeSection === sec
                ? "bg-gray-800 text-green-400 border-b-2 border-green-500"
                : "text-gray-500 hover:text-gray-300 hover:bg-gray-900"
            }`}
          >
            {sec === "usuarios" ? (
              <>
                Usuarios
                {pendingCount > 0 && (
                  <span className="ml-1.5 text-[10px] bg-yellow-700 text-yellow-200 rounded-full px-1.5 py-0.5">
                    {pendingCount}
                  </span>
                )}
              </>
            ) : sec === "tokens" ? "Tokens de radioenlace"
              : sec === "servidores" ? "Servidores"
              : sec === "radioenlaces" ? "Radioenlaces"
              : sec === "monitor" ? "Monitor"
              : sec === "inactividad" ? "Inactividad"
              : "Boletines"}
          </button>
        ))}
      </div>

      {/* Servidores section */}
      {activeSection === "tokens" && (
        <div className="flex-1 overflow-y-auto p-6">
          <RelayTokensPanel token={token} />
        </div>
      )}

      {activeSection === "servidores" && (
        <div className="flex-1 overflow-y-auto p-6">
          <ServersPanel token={token} />
        </div>
      )}

      {/* Radioenlaces section */}
      {activeSection === "radioenlaces" && (
        <div className="flex-1 overflow-y-auto p-6">
          <RelaysPanel token={token} />
        </div>
      )}

      {/* Monitor section */}
      {activeSection === "monitor" && (
        <div className="flex-1 overflow-y-auto p-6">
          <ServerMonitor token={token} />
        </div>
      )}

      {/* Inactividad section */}
      {activeSection === "inactividad" && (
        <div className="flex-1 overflow-y-auto p-6 space-y-6 max-w-2xl">
          <div>
            <h3 className="text-sm font-semibold text-gray-200 mb-1">Control de inactividad</h3>
            <p className="text-xs text-gray-500">
              Cuando ninguna estacion transmite durante el tiempo configurado, el servidor reproduce
              automaticamente un mensaje de audio en todas las salas ocupadas.
            </p>
          </div>

          {inactMsg && (
            <p className={`text-xs px-3 py-2 rounded-lg ${
              inactMsg.startsWith("Error") || inactMsg.startsWith("Ya")
                ? "bg-red-950 text-red-300 border border-red-800"
                : "bg-green-950 text-green-300 border border-green-800"
            }`}>
              {inactMsg}
            </p>
          )}

          {inactConfig === null ? (
            <p className="text-xs text-gray-600">Cargando configuracion...</p>
          ) : (
            <>
              {/* Enable / disable */}
              <div className="bg-gray-900 border border-gray-800 rounded-xl p-5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-gray-200">
                    {inactConfig.enabled ? "Activado" : "Desactivado"}
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    El temporizador {inactConfig.enabled ? "esta corriendo" : "esta detenido"}
                  </p>
                </div>
                <button
                  onClick={() => saveInactConfig({ enabled: !inactConfig.enabled })}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                    inactConfig.enabled
                      ? "bg-red-900 hover:bg-red-800 text-red-200"
                      : "bg-green-800 hover:bg-green-700 text-green-200"
                  }`}
                >
                  {inactConfig.enabled ? "Desactivar" : "Activar"}
                </button>
              </div>

              {/* Timeout input */}
              <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
                <label className="block text-sm font-medium text-gray-200 mb-3">
                  Tiempo de inactividad (minutos)
                </label>
                <div className="flex gap-3 items-center">
                  <input
                    type="number"
                    min="1"
                    max="120"
                    value={inactTimeout}
                    onChange={(e) => setInactTimeout(e.target.value)}
                    className="w-24 bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-100 focus:outline-none focus:border-primary"
                  />
                  <span className="text-xs text-gray-500">minutos (actual: {inactConfig.timeoutMinutes})</span>
                  <button
                    onClick={() => saveInactConfig({ timeoutMinutes: Number(inactTimeout) })}
                    className="ml-auto bg-gray-700 hover:bg-gray-600 text-gray-200 text-sm px-4 py-2 rounded-lg transition-colors"
                  >
                    Guardar
                  </button>
                </div>
              </div>

              {/* Audio file */}
              <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
                <label className="block text-sm font-medium text-gray-200 mb-1">
                  Archivo de audio de anuncio (.wav, 8 kHz mono recomendado)
                </label>
                <p className="text-xs text-gray-500 mb-3">
                  Estado:{" "}
                  <span className={inactConfig.audioExists ? "text-green-400" : "text-yellow-400"}>
                    {inactConfig.audioExists ? "Archivo presente en el servidor" : "Sin archivo — sube uno aqui"}
                  </span>
                </p>
                <label className={`cursor-pointer inline-block px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                  inactUploading
                    ? "bg-gray-800 text-gray-500 cursor-not-allowed"
                    : "bg-blue-900 hover:bg-blue-800 text-blue-200"
                }`}>
                  {inactUploading ? "Subiendo..." : "Seleccionar archivo .wav"}
                  <input
                    type="file"
                    accept=".wav,audio/wav,audio/wave"
                    className="hidden"
                    disabled={inactUploading}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) uploadInactAudio(f);
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>

              {/* Test trigger */}
              <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
                <p className="text-sm font-medium text-gray-200 mb-1">Probar anuncio ahora</p>
                <p className="text-xs text-gray-500 mb-3">Para escuchar el anuncio debes estar conectado y unido a la sala desde el panel principal.</p>
                <div className="flex gap-3 items-center">
                  <input
                    type="text"
                    placeholder="Sala (dejar vacio = primera sala)"
                    value={inactTriggerRoom}
                    onChange={(e) => setInactTriggerRoom(e.target.value)}
                    className="flex-1 bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-600 focus:outline-none focus:border-primary"
                  />
                  <button
                    onClick={triggerInact}
                    disabled={!inactConfig.audioExists}
                    className="bg-orange-900 hover:bg-orange-800 text-orange-200 text-sm px-4 py-2 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    title={inactConfig.audioExists ? "Reproducir ahora" : "Primero sube un archivo de audio"}
                  >
                    Reproducir
                  </button>
                </div>
                {!inactConfig.audioExists && (
                  <p className="text-xs text-yellow-600 mt-2">Sube un archivo .wav para poder probar el anuncio.</p>
                )}
              </div>

              {/* Raw GSM diagnostic replay */}
              <div className="bg-gray-900 border border-cyan-900/60 rounded-xl p-5">
                <p className="text-sm font-medium text-cyan-200 mb-1">Prueba de compatibilidad GSM con v1.13</p>
                <p className="text-xs text-gray-500 mb-3">
                  Envía un archivo GSM ya codificado directamente a los clientes TCP de la sala, sin volver a convertirlo.
                </p>
                <div className="flex flex-wrap gap-3 items-center">
                  <label className="cursor-pointer inline-block px-4 py-2 rounded-lg text-sm font-medium bg-cyan-950 hover:bg-cyan-900 text-cyan-200">
                    {gsmReplayFile ? gsmReplayFile.name : "Seleccionar archivo .gsm"}
                    <input
                      type="file"
                      accept=".gsm,audio/gsm,application/octet-stream"
                      className="hidden"
                      disabled={gsmReplaying}
                      onChange={(e) => setGsmReplayFile(e.target.files?.[0] ?? null)}
                    />
                  </label>
                  <button
                    onClick={replayDiagnosticGsm}
                    disabled={!gsmReplayFile || !inactTriggerRoom.trim() || gsmReplaying}
                    className="bg-cyan-900 hover:bg-cyan-800 text-cyan-100 text-sm px-4 py-2 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {gsmReplaying ? "Enviando..." : "Enviar a v1.13"}
                  </button>
                </div>
                <p className="text-xs text-gray-600 mt-2">
                  Usa la sala indicada arriba. La prueba ocupa la sala durante la reproducción.
                </p>
              </div>
            </>
          )}
        </div>
      )}

      {/* Boletines section */}
      {activeSection === "boletines" && (
        <BulletinPanel token={token} />
      )}

      {/* Users section — filter tabs + list */}
      {activeSection === "usuarios" && <>
      <div className="flex gap-1 px-6 pt-4">
        {(["all", "pending", "active", "inactive"] as const).map((f) => {
          const label = f === "all" ? "Todos" : STATUS_LABEL[f];
          const cnt = f === "all" ? users.length : users.filter(u => u.status === f).length;
          return (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                filter === f
                  ? "bg-gray-700 text-gray-100"
                  : "text-gray-500 hover:text-gray-300 hover:bg-gray-800"
              }`}
            >
              {label}
              {f === "pending" && cnt > 0 ? (
                <span className="ml-1.5 bg-yellow-600 text-white rounded-full px-1.5 py-0.5 text-[10px]">{cnt}</span>
              ) : (
                <span className="ml-1.5 text-gray-600">{cnt}</span>
              )}
            </button>
          );
        })}
        <button onClick={load} className="ml-auto text-xs text-gray-600 hover:text-gray-400 px-2">
          Actualizar
        </button>
      </div>

      {/* Pending alert */}
      {pendingCount > 0 && filter !== "pending" && (
        <div
          className="mx-6 mt-3 rounded-lg bg-yellow-950 border border-yellow-800 px-4 py-2.5 flex items-center gap-2 cursor-pointer"
          onClick={() => setFilter("pending")}
        >
          <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 text-yellow-400 shrink-0">
            <path d="M12 2a10 10 0 1 0 0 20A10 10 0 0 0 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/>
          </svg>
          <p className="text-xs text-yellow-300">
            {pendingCount} solicitud{pendingCount > 1 ? "es" : ""} pendiente{pendingCount > 1 ? "s" : ""} de aprobacion
          </p>
          <span className="ml-auto text-xs text-yellow-600 underline">Ver</span>
        </div>
      )}

      {/* Email notification status & test */}
      {emailStatus && (
        <div className="mx-6 mt-3 rounded-lg bg-gray-900 border border-gray-800 px-4 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                emailStatus.configured ? "bg-green-500" : "bg-yellow-500"
              }`}
            />
            <div className="text-xs text-gray-300 min-w-0">
              <span className="font-medium text-gray-100">Avisos por email:</span>{" "}
              {emailStatus.configured ? (
                <span className="text-gray-400">
                  activo para <span className="text-gray-200">{emailStatus.adminEmail}</span> ({emailStatus.host}:{emailStatus.port})
                </span>
              ) : (
                <span className="text-yellow-300">
                  sin configurar — faltan: {emailStatus.missing.join(", ")}
                </span>
              )}
            </div>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <button
              onClick={() => {
                const next = !showEmailHistory;
                setShowEmailHistory(next);
                if (next) loadEmailHistory();
              }}
              className="text-xs font-medium px-3 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-300 border border-gray-700 transition-colors flex items-center gap-1.5"
            >
              <span>Historial ({emailHistory.length})</span>
              {emailHistory.some((e) => e.outcome === "failed") && (
                <span className="w-1.5 h-1.5 rounded-full bg-red-500" title="Hay errores recientes de envío" />
              )}
              <span className="text-[10px] text-gray-500">{showEmailHistory ? "▲" : "▼"}</span>
            </button>
            <button
              onClick={handleTestEmail}
              disabled={!emailStatus.configured || testingEmail}
              className="text-xs font-medium px-3 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed text-gray-200 border border-gray-700 transition-colors"
            >
              {testingEmail ? "Enviando prueba..." : "Probar envio"}
            </button>
          </div>
          {emailFeedback && (
            <p
              className={`w-full text-xs px-3 py-1.5 rounded-md border ${
                emailFeedback.ok
                  ? "bg-green-950/60 border-green-800 text-green-300"
                  : "bg-red-950/60 border-red-800 text-red-300"
              }`}
            >
              {emailFeedback.text}
            </p>
          )}
          {showEmailHistory && (
            <div className="w-full mt-1 pt-2.5 border-t border-gray-800">
              {emailHistory.length === 0 ? (
                <p className="text-xs text-gray-500">
                  Sin envíos registrados desde el último arranque del servidor.
                </p>
              ) : (
                <div className="max-h-56 overflow-y-auto divide-y divide-gray-800/80">
                  {emailHistory.map((entry) => {
                    const badge = EMAIL_OUTCOME_STYLE[entry.outcome];
                    return (
                      <div key={entry.id} className="py-1.5 text-xs flex flex-col gap-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`text-[10px] border rounded px-1.5 py-0.5 ${badge.cls}`}>
                            {badge.label}
                          </span>
                          <span className="font-medium text-gray-200">
                            {EMAIL_KIND_LABEL[entry.kind]}
                          </span>
                          {entry.callsign && (
                            <span className="font-mono text-gray-300">{entry.callsign}</span>
                          )}
                          {entry.to && (
                            <span className="text-gray-500 truncate max-w-[220px]" title={entry.to}>
                              → {entry.to}
                            </span>
                          )}
                          <span className="ml-auto text-[11px] text-gray-500">
                            {fmtDate(entry.timestamp)}
                          </span>
                        </div>
                        {entry.error && (
                          <p className="text-[11px] text-red-300/90 pl-1 break-words">
                            {entry.error}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-6 py-4">
        {loading && (
          <div className="text-center py-12 text-gray-600 text-sm">Cargando usuarios...</div>
        )}
        {error && (
          <div className="rounded-lg bg-red-950 border border-red-800 px-4 py-3 text-sm text-red-300">{error}</div>
        )}
        {!loading && !error && filtered.length === 0 && (
          <div className="text-center py-12 text-gray-600 text-sm">No hay usuarios en esta categoria.</div>
        )}

        {!loading && !error && filtered.length > 0 && (
          <div className="space-y-2">
            {filtered.map((u) => (
              <div
                key={u.id}
                className={`rounded-xl border p-4 ${
                  u.status === "pending"
                    ? "border-yellow-800 bg-yellow-950/30"
                    : "border-gray-800 bg-gray-900"
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-gray-100 text-sm">{u.callsign}</span>
                      <span className={`text-[10px] border rounded px-1.5 py-0.5 ${STATUS_COLOR[u.status] ?? "bg-gray-800 text-gray-400"}`}>
                        {STATUS_LABEL[u.status] ?? u.status}
                      </span>
                      {u.isRelay && (
                        <span className="text-[10px] border border-orange-700 bg-orange-900 text-orange-300 rounded px-1.5 py-0.5">
                          radioenlace
                        </span>
                      )}
                      {u.role === "admin" && (
                        <span className="text-[10px] border border-blue-700 bg-blue-900 text-blue-300 rounded px-1.5 py-0.5">
                          admin
                        </span>
                      )}
                      {u.role === "relay_operator" && (
                        <span className="text-[10px] border border-amber-700 bg-amber-900 text-amber-300 rounded px-1.5 py-0.5">
                          op. relay
                        </span>
                      )}
                      {u.isAdmin && u.role !== "admin" && (
                        <span className="text-[10px] border border-blue-600 bg-blue-950 text-blue-400 rounded px-1.5 py-0.5">
                          admin global
                        </span>
                      )}
                      {!u.isRelay && u.role !== "admin" && u.role !== "relay_operator" && (
                        <span className="text-[10px] border border-green-800 bg-green-950 text-green-400 rounded px-1.5 py-0.5">
                          usuario
                        </span>
                      )}
                    </div>
                    <div className="flex gap-4 mt-1.5 text-[11px] text-gray-600 flex-wrap items-center">
                      <span>Alta: {fmtDate(u.createdAt)}</span>
                      <span>Ultimo acceso: {fmtDate(u.lastLogin)}</span>
                      {editingEmailId === u.id ? (
                        <span className="flex items-center gap-1.5 flex-wrap">
                          <input
                            type="email"
                            value={emailDraft}
                            onChange={(e) => {
                              setEmailDraft(e.target.value);
                              setEmailDraftError(null);
                            }}
                            placeholder="usuario@ejemplo.com"
                            className="bg-gray-950 border border-gray-700 rounded px-2 py-0.5 text-xs text-gray-100 w-48 focus:outline-none focus:border-orange-500"
                          />
                          <button
                            onClick={() => saveEmail(u.id)}
                            disabled={actionId === u.id}
                            className="bg-orange-600 hover:bg-orange-500 text-white text-[11px] px-2 py-0.5 rounded disabled:opacity-50"
                          >
                            Guardar
                          </button>
                          <button
                            onClick={() => {
                              setEditingEmailId(null);
                              setEmailDraft("");
                              setEmailDraftError(null);
                            }}
                            className="text-gray-400 hover:text-gray-200 text-[11px] px-1.5 py-0.5"
                          >
                            Cancelar
                          </button>
                          {emailDraftError && (
                            <span className="text-red-400 text-[11px]">{emailDraftError}</span>
                          )}
                        </span>
                      ) : (
                        <span className="text-gray-400 flex items-center gap-1.5">
                          <span>
                            Email:{" "}
                            {u.email ? (
                              <span className="text-gray-300">{u.email}</span>
                            ) : (
                              <span className="text-gray-500 italic">sin correo</span>
                            )}
                          </span>
                          <button
                            onClick={() => {
                              setEditingEmailId(u.id);
                              setEmailDraft(u.email ?? "");
                              setEmailDraftError(null);
                            }}
                            className="text-orange-400 hover:text-orange-300 underline"
                          >
                            {u.email ? "Editar" : "Añadir"}
                          </button>
                        </span>
                      )}
                      {u.role === "relay_operator" && u.relayCallsign && (
                        <span className="text-orange-700">Relay: <span className="font-mono text-orange-600">{u.relayCallsign}</span></span>
                      )}
                      {u.role === "relay_operator" && !u.relayCallsign && (
                        <span className="text-yellow-700">Sin relay asignado</span>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                    {u.status === "pending" && (
                      <>
                        <button
                          onClick={() => setStatus(u.id, "active")}
                          disabled={actionId === u.id}
                          className="bg-primary hover:brightness-110 text-primary-foreground text-xs px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                        >
                          Aprobar
                        </button>
                        <button
                          onClick={() => {
                            if (rejectingId === u.id) {
                              setRejectingId(null);
                              setRejectReason("");
                            } else {
                              setRejectingId(u.id);
                              setRejectReason("");
                            }
                          }}
                          disabled={actionId === u.id}
                          className="bg-red-900 hover:bg-red-800 text-red-200 text-xs px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                        >
                          Rechazar
                        </button>
                      </>
                    )}
                    {u.status === "active" && (
                      <button
                        onClick={() => setStatus(u.id, "inactive")}
                        disabled={actionId === u.id}
                        className="bg-gray-700 hover:bg-gray-600 text-gray-200 text-xs px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                      >
                        Desactivar
                      </button>
                    )}
                    {u.status === "inactive" && (
                      <button
                        onClick={() => setStatus(u.id, "active")}
                        disabled={actionId === u.id}
                        className="bg-green-800 hover:bg-green-700 text-green-200 text-xs px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                      >
                        Reactivar
                      </button>
                    )}
                    <button
                      onClick={() => setRelay(u.id, !u.isRelay)}
                      disabled={actionId === u.id}
                      className={`text-xs px-2.5 py-1.5 rounded-lg transition-colors disabled:opacity-50 ${
                        u.isRelay
                          ? "bg-orange-900 hover:bg-orange-800 text-orange-200"
                          : "bg-gray-800 hover:bg-gray-700 text-gray-300"
                      }`}
                      title={u.isRelay ? "Convertir en usuario normal" : "Convertir en radio-enlace (0R-)"}
                    >
                      {u.isRelay ? "Quitar enlace" : "Hacer enlace"}
                    </button>
                    <button
                      onClick={() => setRole(u.id, u.role === "admin" ? "user" : "admin")}
                      disabled={actionId === u.id}
                      className="bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs px-2.5 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                      title={u.role === "admin" ? "Quitar admin" : "Hacer admin"}
                    >
                      {u.role === "admin" ? "Quitar admin" : "Hacer admin"}
                    </button>
                    {u.role !== "admin" && (
                      <button
                        onClick={() => setGlobalAdmin(u.id, !u.isAdmin)}
                        disabled={actionId === u.id}
                        className={`text-xs px-2.5 py-1.5 rounded-lg transition-colors disabled:opacity-50 ${
                          u.isAdmin
                            ? "bg-blue-900 hover:bg-blue-800 text-blue-200"
                            : "bg-gray-800 hover:bg-gray-700 text-gray-300"
                        }`}
                        title={u.isAdmin ? "Quitar acceso admin global" : "Dar acceso admin global (mantiene su rol actual)"}
                      >
                        {u.isAdmin ? "Quitar admin global" : "Admin global"}
                      </button>
                    )}
                    <button
                      onClick={() => {
                        if (u.role === "relay_operator") {
                          setRole(u.id, "user");
                        } else {
                          setRole(u.id, "relay_operator");
                          if (u.role !== "relay_operator") {
                            setEditRelayCs(u.id);
                            setEditRelayCsVal(u.relayCallsign ?? "");
                            setEditRelayCsErr(null);
                          }
                        }
                      }}
                      disabled={actionId === u.id}
                      className={`text-xs px-2.5 py-1.5 rounded-lg transition-colors disabled:opacity-50 ${
                        u.role === "relay_operator"
                          ? "bg-amber-900 hover:bg-amber-800 text-amber-200"
                          : "bg-gray-800 hover:bg-gray-700 text-gray-300"
                      }`}
                      title={u.role === "relay_operator" ? "Quitar rol operador relay" : "Hacer operador relay"}
                    >
                      {u.role === "relay_operator" ? "Quitar op." : "Op. relay"}
                    </button>
                    <button
                      onClick={() => { setResetId(u.id); setResetPw(""); setResetError(null); }}
                      disabled={actionId === u.id}
                      className="bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs px-2.5 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                      title="Cambiar contrasena"
                    >
                      Contrasena
                    </button>
                    <button
                      onClick={() => deleteUser(u.id, u.callsign)}
                      disabled={actionId === u.id}
                      className="bg-red-950 hover:bg-red-900 text-red-300 text-xs px-2.5 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                      title="Eliminar usuario"
                    >
                      Eliminar
                    </button>
                  </div>
                </div>

                {/* Inline rejection with optional reason */}
                {rejectingId === u.id && u.status === "pending" && (
                  <div className="mt-3 pt-3 border-t border-red-900/60 flex items-center gap-2 flex-wrap">
                    <input
                      type="text"
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      maxLength={500}
                      placeholder="Motivo opcional del rechazo (se incluirá en el correo al usuario)"
                      className="flex-1 min-w-[220px] bg-gray-950 border border-red-900/70 rounded-lg px-3 py-1.5 text-xs text-gray-100
                                 placeholder:text-gray-500 focus:outline-none focus:border-red-500"
                    />
                    <button
                      onClick={() => setStatus(u.id, "inactive", rejectReason)}
                      disabled={actionId === u.id}
                      className="bg-red-800 hover:bg-red-700 text-white text-xs font-medium px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                    >
                      Confirmar rechazo
                    </button>
                    <button
                      onClick={() => {
                        setRejectingId(null);
                        setRejectReason("");
                      }}
                      className="text-xs text-gray-400 hover:text-gray-200 px-2 py-1.5"
                    >
                      Cancelar
                    </button>
                  </div>
                )}

                {/* Password reset inline */}
                {resetId === u.id && (
                  <div className="mt-3 pt-3 border-t border-gray-700 flex items-center gap-2">
                    <input
                      type="password"
                      value={resetPw}
                      onChange={(e) => setResetPw(e.target.value)}
                      placeholder="Nueva contrasena (min 4)"
                      className="flex-1 bg-gray-800 border border-gray-700 rounded-lg px-3 py-1.5 text-sm text-gray-100
                                 placeholder:text-gray-600 focus:outline-none focus:border-primary"
                    />
                    <button
                      onClick={() => handleResetPw(u.id)}
                      disabled={resetting}
                      className="bg-primary hover:brightness-110 text-primary-foreground text-xs px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                    >
                      Guardar
                    </button>
                    <button
                      onClick={() => { setResetId(null); setResetPw(""); setResetError(null); }}
                      className="text-gray-500 hover:text-gray-300 text-xs px-2 py-1.5"
                    >
                      Cancelar
                    </button>
                    {resetError && <span className="text-xs text-red-400">{resetError}</span>}
                  </div>
                )}

                {/* Relay callsign inline editor */}
                {editRelayCs === u.id && (
                  <div className="mt-3 pt-3 border-t border-amber-900/40 flex items-center gap-2">
                    <span className="text-xs text-amber-400 shrink-0">Indicativo relay:</span>
                    <input
                      type="text"
                      value={editRelayCsVal}
                      onChange={(e) => setEditRelayCsVal(e.target.value.toUpperCase())}
                      placeholder="Ej: 0R-IN70WN o dejar vacio"
                      maxLength={30}
                      className="flex-1 bg-gray-800 border border-amber-800 rounded-lg px-3 py-1.5 text-sm text-gray-100
                                 font-mono uppercase placeholder:text-gray-600 focus:outline-none focus:border-amber-600"
                    />
                    <button
                      onClick={() => handleSaveRelayCs(u.id)}
                      disabled={savingRelayCs}
                      className="bg-amber-700 hover:bg-amber-600 text-white text-xs px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                    >
                      Guardar
                    </button>
                    <button
                      onClick={() => { setEditRelayCs(null); setEditRelayCsVal(""); setEditRelayCsErr(null); }}
                      className="text-gray-500 hover:text-gray-300 text-xs px-2 py-1.5"
                    >
                      Cancelar
                    </button>
                    {editRelayCsErr && <span className="text-xs text-red-400">{editRelayCsErr}</span>}
                  </div>
                )}
                {/* Edit relay callsign button (when relay_operator and not in edit mode) */}
                {u.role === "relay_operator" && editRelayCs !== u.id && resetId !== u.id && (
                  <div className="mt-2 pt-2 border-t border-gray-800 flex items-center gap-2">
                    <span className="text-xs text-gray-600">Relay asignado: <span className="font-mono text-amber-700">{u.relayCallsign ?? "—"}</span></span>
                    <button
                      onClick={() => { setEditRelayCs(u.id); setEditRelayCsVal(u.relayCallsign ?? ""); setEditRelayCsErr(null); }}
                      className="text-xs text-amber-500 hover:text-amber-300 px-2 py-0.5 rounded hover:bg-gray-800"
                    >
                      Editar
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
      </>}

      {/* Create user modal */}
      {showCreate && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-gray-900 border border-gray-700 rounded-xl p-6 w-full max-w-sm shadow-2xl">
            <h3 className="text-base font-semibold text-gray-100 mb-4">Crear usuario</h3>
            <form onSubmit={handleCreate} className="space-y-3">
              <div>
                <label className="block text-xs text-gray-400 mb-1">Indicativo</label>
                <input
                  type="text"
                  value={createForm.callsign}
                  onChange={(e) => setCreateForm(f => ({ ...f, callsign: e.target.value.toUpperCase() }))}
                  placeholder="Ej: 30RCI184, EA1ABC..."
                  maxLength={20}
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-100
                             font-mono uppercase placeholder:text-gray-600 focus:outline-none focus:border-primary"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-400 mb-1">Contrasena</label>
                <input
                  type="password"
                  value={createForm.password}
                  onChange={(e) => setCreateForm(f => ({ ...f, password: e.target.value }))}
                  placeholder="Contrasena"
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-100
                             placeholder:text-gray-600 focus:outline-none focus:border-primary"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-400 mb-1">Rol</label>
                <select
                  value={createForm.role}
                  onChange={(e) => setCreateForm(f => ({ ...f, role: e.target.value, relayCallsign: "" }))}
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-100 focus:outline-none focus:border-primary"
                >
                  <option value="user">Usuario</option>
                  <option value="relay_operator">Operador relay</option>
                  <option value="admin">Administrador</option>
                </select>
              </div>
              {createForm.role === "relay_operator" && (
                <div>
                  <label className="block text-xs text-gray-400 mb-1">Indicativo relay (0R-…)</label>
                  <input
                    type="text"
                    value={createForm.relayCallsign}
                    onChange={(e) => setCreateForm(f => ({ ...f, relayCallsign: e.target.value.toUpperCase() }))}
                    placeholder="Ej: 0R-CB, 0R-IN70WN"
                    maxLength={20}
                    className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-100
                               font-mono uppercase placeholder:text-gray-600 focus:outline-none focus:border-orange-600"
                  />
                </div>
              )}
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={createForm.isRelay}
                  onChange={(e) => setCreateForm(f => ({ ...f, isRelay: e.target.checked }))}
                  className="accent-primary"
                />
                <span className="text-xs text-gray-300">Marcar como radio-enlace (0R-)</span>
              </label>
              {createError && (
                <p className="text-xs text-red-400">{createError}</p>
              )}
              <div className="flex gap-2 pt-1">
                <button
                  type="submit"
                  disabled={creating}
                  className="flex-1 bg-primary hover:brightness-110 text-primary-foreground text-sm font-medium py-2 rounded-lg transition-colors disabled:opacity-50"
                >
                  {creating ? "Creando..." : "Crear"}
                </button>
                <button
                  type="button"
                  onClick={() => { setShowCreate(false); setCreateError(null); }}
                  className="flex-1 bg-gray-800 hover:bg-gray-700 text-gray-300 text-sm py-2 rounded-lg transition-colors"
                >
                  Cancelar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
