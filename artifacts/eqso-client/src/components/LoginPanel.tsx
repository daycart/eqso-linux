import { useEffect, useState } from "react";
import { getApiBase } from "../lib/homeServer";
import { EqsoLogoMark } from "./EqsoLogoMark";
import {
  formatCountdown,
  parseRetryAfterSeconds,
} from "../lib/rateLimitCountdown";
import { useLanguage } from "@/i18n/LanguageProvider";
import { localizeMessage } from "@/i18n/translations";

export { getApiBase } from "../lib/homeServer";

export interface AuthSession {
  token: string;
  callsign: string;
  isRelay: boolean;
  role: "admin" | "user" | "relay_operator";
  isAdmin: boolean;
  relayCallsign?: string | null;
}

interface LoginPanelProps {
  onAuth: (session: AuthSession) => void;
}

type Mode = "login" | "register";

export function LoginPanel({ onAuth }: LoginPanelProps) {
  const { language, t } = useLanguage();
  const [mode, setMode] = useState<Mode>("login");
  const [callsign, setCallsign] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isRelay, setIsRelay] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingMsg, setPendingMsg] = useState<string | null>(null);
  const [retryAfterSec, setRetryAfterSec] = useState(0);

  useEffect(() => {
    if (retryAfterSec <= 0) return;
    const timer = window.setInterval(() => {
      setRetryAfterSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [retryAfterSec > 0]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (retryAfterSec > 0) return;
    setError(null);
    setPendingMsg(null);

    if (!callsign.trim() || !password) {
      setError("Indicativo y contraseña son obligatorios");
      return;
    }
    if (mode === "register" && password !== confirmPassword) {
      setError("Las contraseñas no coinciden");
      return;
    }

    setLoading(true);
    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const body: Record<string, unknown> = { callsign: callsign.trim(), password };
      if (mode === "register") {
        body.isRelay = isRelay;
        if (email.trim()) body.email = email.trim();
      }

      const res = await fetch(`${getApiBase()}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const data = await res.json();

      // Registration approved → pending
      if (res.status === 202 && data.pending) {
        setPendingMsg(data.message ?? "Registro pendiente de aprobacion por el administrador.");
        setLoading(false);
        return;
      }

      if (res.status === 429) {
        const waitSec = parseRetryAfterSeconds(res, data) ?? 60;
        setRetryAfterSec(waitSec);
        setError(data.error ?? "Demasiados intentos. Inténtalo de nuevo más tarde.");
        setLoading(false);
        return;
      }

      if (!res.ok) {
      setError(data.error ?? "Error desconocido");
        setLoading(false);
        return;
      }

      onAuth({
        token: data.token,
        callsign: data.callsign,
        isRelay: data.isRelay,
        role: data.role ?? "user",
        isAdmin: data.isAdmin ?? (data.role === "admin"),
        relayCallsign: data.relayCallsign ?? null,
      });
    } catch {
      setError("No se pudo conectar con el servidor. Comprueba tu conexion.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-1 items-center justify-center bg-gray-950 p-6">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <EqsoLogoMark className="w-14 h-14 mx-auto mb-4 rounded-xl shadow-lg shadow-primary/20" />
          <h1 className="text-2xl font-extrabold tracking-tight text-gray-100">eqsoweb</h1>
          <p className="text-xs font-mono uppercase tracking-[0.18em] text-primary mt-1.5">CB27 · Radio Link</p>
        </div>

        <div className="bg-gray-900 border border-white/10 rounded-xl p-6 shadow-2xl">
          <div className="flex mb-6 rounded-lg overflow-hidden border border-gray-700 p-0.5 bg-gray-950/60">
            <button
              type="button"
              onClick={() => { setMode("login"); setError(null); setPendingMsg(null); setRetryAfterSec(0); }}
              className={`flex-1 py-2 text-sm font-semibold rounded-md transition-colors ${
                mode === "login"
                  ? "bg-primary text-primary-foreground"
                  : "text-gray-400 hover:text-gray-100"
              }`}
            >
              {t("login.signIn")}
            </button>
            <button
              type="button"
              onClick={() => { setMode("register"); setError(null); setPendingMsg(null); setRetryAfterSec(0); }}
              className={`flex-1 py-2 text-sm font-semibold rounded-md transition-colors ${
                mode === "register"
                  ? "bg-primary text-primary-foreground"
                  : "text-gray-400 hover:text-gray-100"
              }`}
            >
              {t("login.register")}
            </button>
          </div>

          {pendingMsg ? (
            <div className="text-center py-4">
              <div className="w-12 h-12 rounded-full bg-amber-900/40 border border-amber-600/60 flex items-center justify-center mx-auto mb-3">
                <svg viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6 text-amber-400">
                  <path d="M12 2a10 10 0 1 0 0 20A10 10 0 0 0 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/>
                </svg>
              </div>
              <p className="text-sm text-amber-300 font-medium mb-1">{t("login.requestSent")}</p>
              <p className="text-xs text-gray-400 leading-relaxed">{localizeMessage(pendingMsg, language, t)}</p>
              <button
                onClick={() => { setPendingMsg(null); setMode("login"); }}
                className="mt-4 text-xs text-primary hover:brightness-110 underline"
              >
                {t("login.backToSignIn")}
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1.5">
                  {t("login.callsign")}
                </label>
                <input
                  type="text"
                  value={callsign}
                  onChange={(e) => setCallsign(e.target.value.toUpperCase())}
                  placeholder={t("login.callsignPlaceholder")}
                  maxLength={20}
                  autoComplete="username"
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-100
                             placeholder:text-gray-500 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary
                             font-mono tracking-wide uppercase"
                />
                {mode === "register" && (
                  <p className="text-[11px] text-gray-500 mt-1">
                    {t("login.callsignHelp")}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1.5">
                  {t("login.password")}
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t("login.password")}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-100
                             placeholder:text-gray-500 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </div>

              {mode === "register" && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-gray-400 mb-1.5">
                      {t("login.confirmPassword")}
                    </label>
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder={t("login.repeatPassword")}
                      autoComplete="new-password"
                      className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-100
                                 placeholder:text-gray-500 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-gray-400 mb-1.5">
                      {t("login.email")} <span className="text-gray-500 font-normal">{t("login.optional")}</span>
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={t("login.emailPlaceholder")}
                      maxLength={255}
                      autoComplete="email"
                      className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-100
                                 placeholder:text-gray-500 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                    />
                    <p className="text-[11px] text-gray-500 mt-1">
                      {t("login.emailNotice")}
                    </p>
                  </div>

                  <div className="rounded-lg border border-gray-700 p-3 space-y-2">
                    <p className="text-xs font-medium text-gray-400">{t("login.userType")}</p>
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input
                        type="radio"
                        name="userType"
                        checked={!isRelay}
                        onChange={() => setIsRelay(false)}
                        className="mt-0.5 accent-orange-500"
                      />
                      <div>
                        <span className="text-sm text-gray-100 font-medium">{t("login.normalUser")}</span>
                        <p className="text-xs text-gray-400 mt-0.5">
                          {t("login.normalUserDescription")}
                        </p>
                      </div>
                    </label>
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input
                        type="radio"
                        name="userType"
                        checked={isRelay}
                        onChange={() => setIsRelay(true)}
                        className="mt-0.5 accent-orange-500"
                      />
                      <div>
                        <span className="text-sm text-gray-100 font-medium">{t("login.radioLink")}</span>
                        <p className="text-xs text-gray-400 mt-0.5">
                          {t("login.radioLinkDescription")}
                        </p>
                      </div>
                    </label>
                  </div>

                  <div className="rounded-lg bg-amber-950/60 border border-amber-700/60 px-3 py-2.5">
                    <p className="text-xs text-amber-200">
                      {t("login.registrationPending")}
                    </p>
                  </div>
                </>
              )}

              {error && (
                <div className="rounded-lg bg-red-950 border border-red-800 px-3 py-2.5 space-y-1">
                  <p className="text-sm text-red-300">{localizeMessage(error, language, t)}</p>
                  {retryAfterSec > 0 && (
                    <p className="text-xs font-mono text-amber-300">
                      {t("login.wait", { time: formatCountdown(retryAfterSec) })}
                    </p>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={loading || retryAfterSec > 0}
                className="w-full bg-primary hover:brightness-110 disabled:bg-gray-700 disabled:text-gray-400 disabled:cursor-not-allowed
                           text-primary-foreground font-semibold py-2.5 rounded-lg text-sm transition-all mt-2"
              >
                {loading
                  ? t("login.processing")
                  : retryAfterSec > 0
                    ? t("login.wait", { time: formatCountdown(retryAfterSec) })
                    : mode === "login"
                      ? t("login.enter")
                      : t("login.requestAccess")}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
