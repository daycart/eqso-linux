import { useState, useEffect } from "react";
import { ConnectionStatus, EqsoServer, KNOWN_SERVERS } from "@/hooks/useEqsoClient";
import type { AuthSession } from "@/components/LoginPanel";
import { EqsoLogoMark } from "./EqsoLogoMark";
import { useLanguage } from "@/i18n/LanguageProvider";
import { localizeMessage, type TranslationKey } from "@/i18n/translations";

const fallbackServerText: Record<string, { label: TranslationKey; description: TranslationKey }> = {
  local: { label: "server.local.label", description: "server.local.description" },
  "vm-asorapa": { label: "server.vmAsorapa.label", description: "server.vmAsorapa.description" },
  asorapa: { label: "server.asorapa.label", description: "server.asorapa.description" },
  "eqso-main": { label: "server.eqsoMain.label", description: "server.eqsoMain.description" },
  custom: { label: "server.custom.label", description: "server.custom.description" },
};

interface ConnectPanelProps {
  status: ConnectionStatus;
  error: string | null;
  rooms: string[];
  callsign: string;
  selectedRoom: string;
  statusMessage: string;
  password: string;
  selectedServer: EqsoServer;
  servers?: EqsoServer[];
  auth?: AuthSession | null;
  onCallsignChange: (v: string) => void;
  onRoomChange: (v: string) => void;
  onStatusMessageChange: (v: string) => void;
  onPasswordChange: (v: string) => void;
  onConnect: (server: EqsoServer, customHost?: string, customPort?: number) => void;
  onJoin: () => void;
}

export function ConnectPanel({
  status,
  error,
  rooms,
  callsign,
  selectedRoom,
  statusMessage,
  password,
  servers: serversProp,
  auth,
  onCallsignChange,
  onRoomChange,
  onStatusMessageChange,
  onPasswordChange,
  onConnect,
  onJoin,
}: ConnectPanelProps) {
  const { language, t } = useLanguage();
  const isAuthenticated = !!auth;
  const isRelay = auth?.isRelay ?? false;
  const displayCallsign = isAuthenticated
    ? (isRelay
        ? (auth!.callsign.startsWith("0R-") ? auth!.callsign : `0R-${auth!.callsign}`)
        : auth!.callsign)
    : null;
  const isConnected = status === "connected";
  const isConnecting = status === "connecting";

  const serverList = serversProp && serversProp.length > 0 ? serversProp : KNOWN_SERVERS;
  const serverLabel = (server: EqsoServer) => {
    const keys = fallbackServerText[server.id];
    const preset = KNOWN_SERVERS.find((known) => known.id === server.id);
    return language === "en" && keys && preset?.label === server.label
      ? t(keys.label)
      : server.label;
  };
  const serverDescription = (server: EqsoServer) => {
    const keys = fallbackServerText[server.id];
    const preset = KNOWN_SERVERS.find((known) => known.id === server.id);
    return language === "en" && keys && preset?.description === server.description
      ? t(keys.description)
      : server.description;
  };

  const [chosenServerId, setChosenServerId] = useState<string>(serverList[0].id);
  const [editHost, setEditHost] = useState("");
  const [editPort, setEditPort] = useState(2171);
  const [connectedServerLabel, setConnectedServerLabel] = useState("");

  const chosenServer = serverList.find((s) => s.id === chosenServerId) ?? serverList[0];
  const isRemote = chosenServer.mode === "remote";

  useEffect(() => {
    if (chosenServer.host !== undefined) {
      setEditHost(chosenServer.host);
    }
    if (chosenServer.port !== undefined) {
      setEditPort(chosenServer.port);
    }
    if (chosenServer.defaultRooms?.[0]) {
      onRoomChange(chosenServer.defaultRooms[0]);
    }
  }, [chosenServerId]);

  const availableRooms =
    rooms.length > 0
      ? rooms
      : chosenServer.defaultRooms?.length
      ? chosenServer.defaultRooms
      : ["GENERAL", "CB27"];

  const handleConnect = () => {
    const label = chosenServer.id === "custom"
      ? `${editHost}:${editPort}`
      : chosenServer.label;
    setConnectedServerLabel(label);

    if (isRemote) {
      onConnect(chosenServer, editHost, editPort);
    } else {
      onConnect(chosenServer);
    }
  };

  const handleChangeServer = () => {
    if (isRemote) {
      onConnect(chosenServer, editHost, editPort);
    } else {
      onConnect(chosenServer);
    }
  };

  const hostIsValid = editHost.trim().length > 0;
  const canConnect = !isConnecting && (!isRemote || hostIsValid);

  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <EqsoLogoMark className="w-16 h-16 mx-auto mb-4 rounded-2xl shadow-lg shadow-primary/15" />
          <h1 className="text-2xl font-extrabold tracking-tight text-gray-100">eqsoweb</h1>
          <p className="text-xs font-mono uppercase tracking-[0.18em] text-primary mt-1.5">{t("connect.subtitle")}</p>
        </div>

        <div className="bg-gray-900 border border-white/10 rounded-xl p-6 space-y-5 shadow-2xl">
          {error && (
            <div className="bg-red-950/50 border border-red-800 text-red-300 text-sm rounded-lg px-4 py-3">
              {localizeMessage(error, language, t)}
            </div>
          )}

          {/* SERVER PRESET SELECTOR */}
          <div>
            <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1.5">
              {t("connect.server")}
            </label>
            <select
              value={chosenServerId}
              onChange={(e) => setChosenServerId(e.target.value)}
              disabled={isConnected}
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-gray-100 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary text-sm disabled:opacity-60"
            >
              {serverList.map((s) => (
                <option key={s.id} value={s.id}>
                  {serverLabel(s)}
                </option>
              ))}
            </select>
            {chosenServer.description && (
              <p className="text-xs text-gray-500 mt-1 ml-1">
                {serverDescription(chosenServer)}
              </p>
            )}
          </div>

          {/* HOST + PORT — visible for all remote servers, editable */}
          {isRemote && (
            <div className="flex gap-2">
              <div className="flex-1">
                <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1.5">
                  {t("connect.host")}
                </label>
                <input
                  type="text"
                  value={editHost}
                  onChange={(e) => setEditHost(e.target.value)}
                  placeholder={t("connect.hostPlaceholder")}
                  disabled={isConnected}
                  spellCheck={false}
                  autoCapitalize="none"
                  autoCorrect="off"
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-white placeholder-gray-600 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary font-mono text-sm disabled:opacity-60"
                />
              </div>
              <div className="w-24">
                <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1.5">
                  {t("connect.port")}
                </label>
                <input
                  type="number"
                  value={editPort}
                  onChange={(e) => setEditPort(Number(e.target.value))}
                  min={1}
                  max={65535}
                  disabled={isConnected}
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-white focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary font-mono text-sm disabled:opacity-60"
                />
              </div>
            </div>
          )}

          <div className="border-t border-gray-800" />

          {/* CALLSIGN */}
          <div>
            <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1.5">
              {t("connect.callsign")}
            </label>

            {isAuthenticated ? (
              /* Authenticated: show identity badge, callsign fixed from session */
              <div className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 ${
                isRelay
                  ? "border-orange-800 bg-orange-950/30"
                  : "border-green-800 bg-green-950/30"
              }`}>
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 ${
                  isRelay ? "bg-orange-800 text-orange-100" : "bg-green-800 text-green-100"
                }`}>
                  {displayCallsign![0]}
                </div>
                <div className="min-w-0">
                  <p className="font-mono font-bold text-white text-sm">{displayCallsign}</p>
                  <p className="text-xs text-gray-500">
                    {isRelay ? t("connect.radioLinkType") : t("connect.normalUser")}
                  </p>
                </div>
              </div>
            ) : (
              /* Legacy unauthenticated: 0R- prefix + editable callsign */
              <>
                <div className="flex items-center bg-gray-800 border border-gray-700 rounded-lg focus-within:border-green-500 focus-within:ring-1 focus-within:ring-green-500 overflow-hidden">
                  <span className="px-2.5 py-2.5 text-green-400 font-mono text-sm select-none border-r border-gray-700 bg-gray-900">0R-</span>
                  <input
                    type="text"
                    value={callsign}
                    onChange={(e) => onCallsignChange(e.target.value.toUpperCase())}
                    placeholder="IN80AU"
                    maxLength={10}
                    className="flex-1 bg-transparent px-3 py-2.5 text-white placeholder-gray-600 focus:outline-none font-mono text-sm"
                  />
                </div>
                {callsign.length > 0 && (
                  <p className="mt-1 text-xs text-gray-600">
                    {t("connect.appearsAs")}{" "}
                    <span className="font-mono text-green-400">0R-{callsign.toUpperCase()}</span>
                  </p>
                )}
                <p className="mt-1 text-xs text-gray-600">
                  {t("connect.maxCharacters")}
                </p>
              </>
            )}
          </div>

          {/* ROOM */}
          <div>
            <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1.5">
              {t("connect.room")}
            </label>
            <select
              value={selectedRoom}
              onChange={(e) => onRoomChange(e.target.value)}
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-white focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary text-sm"
            >
              {availableRooms.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>

          {/* STATUS MESSAGE */}
          <div>
            <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1.5">
              {t("connect.statusMessage")}{" "}
              <span className="text-gray-600 font-normal normal-case">{t("connect.optional")}</span>
            </label>
            <input
              type="text"
              value={statusMessage}
              onChange={(e) => onStatusMessageChange(e.target.value)}
              placeholder="CB27 link via internet..."
              maxLength={100}
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-white placeholder-gray-600 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary text-sm"
            />
          </div>

          {/* PASSWORD */}
          <div>
            <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1.5">
              {t("connect.serverPassword")}{" "}
              <span className="text-gray-600 font-normal normal-case">{t("connect.ifRequired")}</span>
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => onPasswordChange(e.target.value)}
              placeholder={t("connect.noPassword")}
              autoComplete="current-password"
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-white placeholder-gray-600 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary text-sm"
            />
          </div>

          {/* ACTIONS */}
          {!isConnected ? (
            <button
              onClick={handleConnect}
              disabled={!canConnect}
              className="w-full bg-primary hover:brightness-110 disabled:bg-gray-700 disabled:text-gray-500 text-primary-foreground font-semibold rounded-lg py-3 transition-all"
            >
              {isConnecting ? t("connect.connecting") : t("connect.connect")}
            </button>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-emerald-400 text-sm">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse flex-shrink-0" />
                <span>
                  {t("connect.connected")}
                  {connectedServerLabel ? (
                    <span className="text-gray-100"> · {connectedServerLabel}</span>
                  ) : null}
                </span>
              </div>
              <button
                onClick={onJoin}
                disabled={isAuthenticated ? !displayCallsign : !callsign.trim()}
                className="w-full bg-primary hover:brightness-110 disabled:bg-gray-700 disabled:text-gray-500 text-primary-foreground font-semibold rounded-lg py-3 transition-all"
              >
                {t("connect.enterRoom", { room: selectedRoom })}
              </button>
              <button
                onClick={handleChangeServer}
                className="w-full text-xs text-gray-400 hover:text-gray-200 py-1 transition-colors"
              >
                {t("connect.changeServer")}
              </button>
            </div>
          )}
        </div>

        <div className="mt-4 bg-gray-900/60 border border-white/10 rounded-lg p-4">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">
            {t("connect.windowsTitle")}
          </p>
          <p className="text-xs text-gray-400 leading-relaxed">
            {t("connect.windowsDetails")}
          </p>
        </div>
      </div>
    </div>
  );
}
