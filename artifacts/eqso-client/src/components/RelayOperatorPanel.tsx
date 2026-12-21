import { useState, useEffect, useCallback, useRef } from "react";
import { getApiBase } from "./LoginPanel";
import { getRelayWsUrl } from "../lib/homeServer";
import { useLanguage } from "@/i18n/LanguageProvider";
import { localizeMessage, type TranslationKey } from "@/i18n/translations";

interface TelemetryData {
  rmsLevel: number;
  voxActive: boolean;
  txPackets: number;
  rxPackets: number;
  /** 0=idle  1=TX (relay→server)  2=RX (server→relay) */
  pttState: 0 | 1 | 2;
  uptimeSeconds: number;
  receivedAt: number;
  stale: boolean;
  /** VOX trigger threshold in RMS units (v1.3+ daemons only) */
  voxThresholdRms?: number;
}

interface RelayStatus {
  online: boolean;
  callsign?: string | null;
  room?: string | null;
  protocol?: string;
  connectedAt?: number;
  uptimeMs?: number;
  txBytes?: number;
  rxBytes?: number;
  pttActive?: boolean;
  reason?: string;
  telemetry?: TelemetryData | null;
}

interface RoomStatus {
  room: string | null;
  memberCount: number;
  pttActive: boolean;
  relayIsTx: boolean;
}

interface RelayOperatorPanelProps {
  token: string;
  relayCallsign: string | null | undefined;
  /** When true the operator is confined — "Volver" is hidden */
  confined?: boolean;
  onClose: () => void;
}

function fmtUptime(ms: number): string {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  if (h > 0) return `${h}h ${m % 60}m`;
  if (m > 0) return `${m}m ${s % 60}s`;
  return `${s}s`;
}

function authHdr(token: string) {
  return { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
}

const RMS_MAX = 3500; // umbral visual: RMS a partir del cual la barra llega al 100%

const COMMANDS = [
  { id: "test_ptt",  labelKey: "relay.command.testPtt", color: "bg-orange-700 hover:bg-orange-600" },
  { id: "mute_rx",   labelKey: "relay.command.muteRx", color: "bg-yellow-700 hover:bg-yellow-600" },
  { id: "unmute_rx", labelKey: "relay.command.unmuteRx", color: "bg-blue-700 hover:bg-blue-600" },
  { id: "reconnect", labelKey: "relay.command.reconnect", color: "bg-red-800 hover:bg-red-700" },
] as const;

const PTT_STATE_COLOR: Record<0 | 1 | 2, string> = {
  0: "text-gray-500 bg-gray-900 border-gray-700",
  1: "text-red-300 bg-red-950 border-red-800",
  2: "text-blue-300 bg-blue-950 border-blue-800",
};
const PTT_DOT_COLOR: Record<0 | 1 | 2, string> = {
  0: "bg-gray-600",
  1: "bg-red-500 animate-pulse",
  2: "bg-blue-500 animate-pulse",
};

export function RelayOperatorPanel({ token, relayCallsign, confined, onClose }: RelayOperatorPanelProps) {
  const { language, t } = useLanguage();
  const [status, setStatus] = useState<RelayStatus | null>(null);
  const [room, setRoom] = useState<RoomStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const [cmdLoading, setCmdLoading] = useState<string | null>(null);
  const [cmdResult, setCmdResult] = useState<string | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);

  const pollStatus = useCallback(async () => {
    try {
      const res = await fetch(`${getApiBase()}/api/relay-operator/status`, { headers: authHdr(token) });
      if (res.ok) setStatus(await res.json());
      setError(null);
    } catch {
      setError("Error de conexión con el servidor");
    }
  }, [token]);

  const pollRoom = useCallback(async () => {
    try {
      const res = await fetch(`${getApiBase()}/api/relay-operator/room`, { headers: authHdr(token) });
      if (res.ok) setRoom(await res.json());
    } catch { /* non-critical */ }
  }, [token]);

  const poll = useCallback(async () => {
    await Promise.all([pollStatus(), pollRoom()]);
    setLastUpdate(new Date());
  }, [pollStatus, pollRoom]);

  // ── WebSocket push (telemetry + online/offline events) ────────────────────
  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let destroyed = false;

    function connect() {
      if (destroyed) return;
      const url = `${getRelayWsUrl()}?token=${encodeURIComponent(token)}`;
      ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => { if (!destroyed) setWsConnected(true); };

      ws.onmessage = (evt) => {
        if (destroyed) return;
        try {
          const msg = JSON.parse(evt.data as string) as {
            type: string; callsign?: string;
            data?: TelemetryData & { stale?: boolean };
          };
          if (msg.type === "telemetry" && msg.data) {
            setStatus(prev => prev ? { ...prev, online: true, telemetry: msg.data } : prev);
            setLastUpdate(new Date());
          } else if (msg.type === "offline") {
            setStatus(prev => prev
              ? { ...prev, online: false, telemetry: prev.telemetry ? { ...prev.telemetry, stale: true } : null }
              : prev);
            setLastUpdate(new Date());
          }
        } catch { /* ignore malformed */ }
      };

      ws.onclose = () => {
        setWsConnected(false);
        wsRef.current = null;
        if (!destroyed) reconnectTimer = setTimeout(connect, 5000);
      };
      ws.onerror = () => ws?.close();
    }

    connect();
    return () => {
      destroyed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
      wsRef.current = null;
    };
  }, [token]);

  // ── HTTP polling — full status on mount, then slower background sync ──────
  useEffect(() => {
    poll();
    // Room status doesn't come via WS, poll it every 5s
    // Full status poll as backup every 10s
    const roomTimer = setInterval(pollRoom, 5000);
    const statusTimer = setInterval(pollStatus, 10_000);
    return () => { clearInterval(roomTimer); clearInterval(statusTimer); };
  }, [poll, pollRoom, pollStatus]);

  async function sendCommand(command: string) {
    setCmdLoading(command);
    setCmdResult(null);
    try {
      const res = await fetch(`${getApiBase()}/api/relay-operator/command`, {
        method: "POST",
        headers: authHdr(token),
        body: JSON.stringify({ command }),
      });
      const data = await res.json() as { ok?: boolean; error?: string };
      if (res.ok) {
        setCmdResult(t("relay.commandSent", { command }));
        setTimeout(() => setCmdResult(null), 4000);
        if (command !== "reconnect") await poll();
      } else {
        const message = localizeMessage(data.error ?? "Error desconocido", language, t) ?? t("auth.unknownError");
        setCmdResult(t("relay.commandFailed", { message }));
      }
    } catch {
      setCmdResult(localizeMessage("Error de conexión", language, t) ?? t("message.connectionError"));
    } finally {
      setCmdLoading(null);
    }
  }

  const connected = status?.online === true;
  const telemetry = status?.telemetry;
  const hasLiveTelemetry = !!telemetry && !telemetry.stale;
  const rmsBarPct = Math.min(100, ((telemetry?.rmsLevel ?? 0) / RMS_MAX) * 100);
  const pttState: 0 | 1 | 2 = hasLiveTelemetry ? (telemetry!.pttState ?? 0) : 0;

  return (
    <div className="flex flex-col flex-1 bg-gray-950 overflow-hidden">
      {/* Header */}
      <div className="border-b border-gray-800 px-6 py-4 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-gray-100">{t("relay.title")}</h2>
          <p className="text-xs text-gray-500 mt-0.5">
            {t("relay.subtitle")}
            {relayCallsign && (
              <span className="ml-2 font-mono text-orange-400">{relayCallsign}</span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className={`flex items-center gap-1 text-[10px] ${wsConnected ? "text-green-500" : "text-gray-600"}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${wsConnected ? "bg-green-500" : "bg-gray-600"}`} />
            {wsConnected ? t("relay.live") : lastUpdate ? lastUpdate.toLocaleTimeString(language === "es" ? "es-ES" : "en-GB") : t("header.connecting")}
          </span>
          {!confined && (
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-200 text-sm px-3 py-2 rounded-lg hover:bg-gray-800 transition-colors"
            >
              {t("relay.back")}
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-5 max-w-2xl">
        {error && (
          <p className="text-xs bg-red-950 border border-red-800 text-red-300 rounded-lg px-3 py-2">
            {localizeMessage(error, language, t)}
          </p>
        )}

        {!relayCallsign && (
          <div className="bg-yellow-950 border border-yellow-800 rounded-xl p-5">
            <p className="text-sm text-yellow-300 font-medium">{t("relay.noAssignmentTitle")}</p>
            <p className="text-xs text-yellow-600 mt-1">{t("relay.noAssignmentText")}</p>
          </div>
        )}

        {/* ── Estado de conexión ── */}
        <div className={`rounded-xl border p-5 ${
          connected ? "border-green-800 bg-green-950/20" : "border-gray-800 bg-gray-900"
        }`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className={`inline-block w-3 h-3 rounded-full ${
                connected ? "bg-green-500 animate-pulse" : "bg-red-600"
              }`} />
              <span className="text-sm font-semibold text-gray-100">
                {connected ? t("relay.online") : t("relay.offline")}
              </span>
            </div>
            {connected && (
              <span className={`flex items-center gap-1.5 text-xs font-medium border rounded-lg px-2.5 py-1 ${PTT_STATE_COLOR[pttState]}`}>
                <span className={`w-2 h-2 rounded-full ${PTT_DOT_COLOR[pttState]}`} />
                {t((pttState === 0 ? "relay.state.idle" : pttState === 1 ? "relay.state.tx" : "relay.state.rx") as TranslationKey)}
              </span>
            )}
          </div>
          {status?.reason && !connected && (
            <p className="text-xs text-gray-500 mt-2 ml-5">{localizeMessage(status.reason, language, t)}</p>
          )}

          {connected && (
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="bg-gray-800/50 rounded-lg p-3">
                <p className="text-[10px] text-gray-500 uppercase tracking-wider mb-1">{t("relay.room")}</p>
                <p className="text-sm font-mono text-gray-100">{status?.room ?? "—"}</p>
              </div>
              <div className="bg-gray-800/50 rounded-lg p-3">
                <p className="text-[10px] text-gray-500 uppercase tracking-wider mb-1">{t("relay.onlineTime")}</p>
                <p className="text-sm font-mono text-gray-100">
                  {status?.uptimeMs != null ? fmtUptime(status.uptimeMs) : "—"}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* ── Telemetría en vivo ── */}
        {connected && (
          <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-gray-200">{t("relay.telemetry")}</h3>
              {hasLiveTelemetry ? (
                <span className="text-[10px] text-gray-500">
                  {t("relay.updated")} {new Date(telemetry!.receivedAt).toLocaleTimeString(language === "es" ? "es-ES" : "en-GB")}
                </span>
              ) : (
                <span className="text-[10px] text-yellow-600 bg-yellow-950 border border-yellow-800 rounded px-2 py-0.5">
                  {t("relay.noData")}
                </span>
              )}
            </div>

            {/* Uptime desde telemetría + PTT state strip */}
            {hasLiveTelemetry && (
              <div className="flex items-center gap-2 mb-3 flex-wrap">
                <span className="text-[10px] text-gray-600">
                  {t("relay.daemonUptime")} <span className="text-gray-400 font-mono">{fmtUptime(telemetry!.uptimeSeconds * 1000)}</span>
                </span>
              </div>
            )}

            {/* Barra RMS + VOX */}
            <div className="mb-4">
              <div className="flex justify-between items-center text-xs mb-1.5">
                <span className="text-gray-500">{t("relay.audioLevel")}</span>
                <div className="flex items-center gap-2">
                  {telemetry?.voxActive && (
                    <span className="text-[10px] font-semibold text-red-400 bg-red-950 border border-red-800 rounded px-1.5 py-0.5 animate-pulse">
                      {t("relay.voxActive")}
                    </span>
                  )}
                  <span className={`font-mono ${hasLiveTelemetry ? "text-gray-300" : "text-gray-600"}`}>
                    {hasLiveTelemetry ? telemetry!.rmsLevel : "—"}
                  </span>
                  {hasLiveTelemetry && telemetry!.voxThresholdRms != null && (
                    <span className="text-[10px] text-gray-600 font-mono">
                      / {t("relay.threshold").toLowerCase()} {telemetry!.voxThresholdRms}
                    </span>
                  )}
                </div>
              </div>
              <div className="relative h-3 bg-gray-800 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    !hasLiveTelemetry ? "bg-gray-700 w-0" :
                    telemetry!.voxActive ? "bg-red-500" :
                    rmsBarPct > 60 ? "bg-yellow-500" : "bg-blue-600"
                  }`}
                  style={{ width: `${hasLiveTelemetry ? rmsBarPct : 0}%` }}
                />
                {hasLiveTelemetry && telemetry!.voxThresholdRms != null && (() => {
                  const threshPct = Math.min(100, (telemetry!.voxThresholdRms! / RMS_MAX) * 100);
                  return (
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-orange-400 opacity-80"
                      style={{ left: `${threshPct}%` }}
                       title={t("relay.thresholdVox", { value: telemetry!.voxThresholdRms })}
                    />
                  );
                })()}
              </div>
              {hasLiveTelemetry && telemetry!.voxThresholdRms != null && (
                <div className="flex items-center gap-1 mt-1">
                  <div className="w-2 h-px bg-orange-400" />
                    <span className="text-[10px] text-gray-600">
                    {t("relay.thresholdVox", { value: telemetry!.voxThresholdRms })}
                  </span>
                </div>
              )}
            </div>

            {/* Paquetes TX / RX */}
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-gray-800/50 rounded-lg p-3">
                <p className="text-[10px] text-gray-500 uppercase tracking-wider mb-1">{t("relay.txPackets")}</p>
                <p className={`text-sm font-mono ${hasLiveTelemetry ? "text-green-400" : "text-gray-600"}`}>
                  {hasLiveTelemetry ? (telemetry!.txPackets).toLocaleString(language === "es" ? "es-ES" : "en-GB") : "—"}
                </p>
              </div>
              <div className="bg-gray-800/50 rounded-lg p-3">
                <p className="text-[10px] text-gray-500 uppercase tracking-wider mb-1">{t("relay.rxPackets")}</p>
                <p className={`text-sm font-mono ${hasLiveTelemetry ? "text-blue-400" : "text-gray-600"}`}>
                  {hasLiveTelemetry ? (telemetry!.rxPackets).toLocaleString(language === "es" ? "es-ES" : "en-GB") : "—"}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ── Sala actual ── */}
        {connected && room?.room && (
          <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-gray-200">
                {t("relay.room")}: <span className="font-mono text-green-400">{room.room}</span>
              </h3>
              <div className="flex items-center gap-3">
                <span className="text-[10px] text-gray-500">
                  {t(room.memberCount === 1 ? "relay.roomUsers.one" : "relay.roomUsers.many", { count: room.memberCount })}
                </span>
                {room.pttActive && (
                  <span className="flex items-center gap-1.5 text-xs text-orange-300">
                    <span className="w-2 h-2 rounded-full bg-orange-500 animate-pulse" />
                    {room.relayIsTx ? t("relay.youTransmit") : t("relay.channelActive")}
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ── Acciones ── */}
        {connected && (
          <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-gray-200 mb-3">{t("relay.actions")}</h3>
            <div className="flex flex-wrap gap-2">
              {COMMANDS.map(cmd => (
                <button
                  key={cmd.id}
                  onClick={() => sendCommand(cmd.id)}
                  disabled={!!cmdLoading}
                  className={`${cmd.color} text-white text-xs font-medium px-4 py-2 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed`}
                >
                  {cmdLoading === cmd.id ? (
                    <span className="flex items-center gap-1.5">
                      <span className="w-3 h-3 border border-white/50 border-t-white rounded-full animate-spin" />
                      {t(cmd.labelKey)}
                    </span>
                  ) : t(cmd.labelKey)}
                </button>
              ))}
            </div>
            {cmdResult && (
              <p className={`text-xs mt-2.5 ${cmdResult.startsWith("Error") ? "text-red-400" : "text-green-400"}`}>
                {cmdResult}
              </p>
            )}
          </div>
        )}

        {/* Hint cuando offline */}
        {!connected && relayCallsign && (
          <div className="bg-gray-900 border border-dashed border-gray-700 rounded-xl p-5 text-center">
            <p className="text-sm text-gray-500">
              {t("relay.offlineHint", { callsign: relayCallsign })}
            </p>
            <p className="text-xs text-gray-600 mt-1">
              {t("relay.offlineHelp")}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
