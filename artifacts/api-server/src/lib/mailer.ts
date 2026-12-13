import nodemailer from "nodemailer";
import type { Transporter } from "nodemailer";
import { logger as defaultLogger } from "./logger";

const DEFAULT_APP_PUBLIC_URL = "https://app.eqsoweb.com";
const DEFAULT_SMTP_PORT = 587;
const MAX_EMAIL_HISTORY = 50;

export type EmailHistoryKind =
  | "admin_new_registration"
  | "admin_test"
  | "user_approved"
  | "user_rejected";

export type EmailHistoryOutcome = "sent" | "failed" | "skipped";

export interface EmailHistoryEntry {
  id: number;
  timestamp: string;
  kind: EmailHistoryKind;
  callsign: string | null;
  to: string | null;
  outcome: EmailHistoryOutcome;
  messageId?: string;
  error?: string;
}

let nextHistoryId = 1;
const emailHistory: EmailHistoryEntry[] = [];

function sanitizeErrorMessage(raw: string, secretPass?: string | null): string {
  let clean = raw;
  if (secretPass && secretPass.length > 0) {
    clean = clean.split(secretPass).join("***");
  }
  clean = clean.replace(/\s+/g, " ").trim();
  return clean.length > 240 ? `${clean.slice(0, 237)}...` : clean;
}

function appendEmailHistory(entry: Omit<EmailHistoryEntry, "id" | "timestamp">): EmailHistoryEntry {
  const full: EmailHistoryEntry = {
    id: nextHistoryId++,
    timestamp: new Date().toISOString(),
    ...entry,
  };
  emailHistory.unshift(full);
  if (emailHistory.length > MAX_EMAIL_HISTORY) {
    emailHistory.length = MAX_EMAIL_HISTORY;
  }
  return full;
}

export function getEmailHistory(limit = MAX_EMAIL_HISTORY): EmailHistoryEntry[] {
  const clamped = Math.max(1, Math.min(MAX_EMAIL_HISTORY, Math.floor(limit) || MAX_EMAIL_HISTORY));
  return emailHistory.slice(0, clamped).map((item) => ({ ...item }));
}

export function clearEmailHistory(): void {
  emailHistory.length = 0;
  nextHistoryId = 1;
}

export interface MailerLogger {
  info: (obj: Record<string, unknown>, msg: string) => void;
  warn: (obj: Record<string, unknown>, msg: string) => void;
  error: (obj: Record<string, unknown>, msg: string) => void;
}

export interface MailerConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string | null;
  pass: string | null;
  from: string;
  adminEmails: string[];
  adminPanelUrl: string;
}

export interface MailerConfigStatus {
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

export interface NewUserRegistrationEmailInput {
  callsign: string;
  isRelay: boolean;
  email?: string | null;
  registeredAt?: Date;
}

export interface UserStatusEmailInput {
  callsign: string;
  email: string | null | undefined;
  status: "active" | "inactive";
  reason?: string | null;
}

export function normalizeOptionalEmail(raw: unknown): { email: string | null; valid: boolean } {
  if (raw === undefined || raw === null) return { email: null, valid: true };
  if (typeof raw !== "string") return { email: null, valid: false };
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return { email: null, valid: true };
  if (trimmed.length > 255) return { email: null, valid: false };
  const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRe.test(trimmed)) return { email: null, valid: false };
  return { email: trimmed, valid: true };
}

export interface MailSendResult {
  sent: boolean;
  skipped?: boolean;
  missing?: string[];
  messageId?: string;
  error?: string;
}

export interface TestMailResult {
  ok: boolean;
  to?: string;
  messageId?: string;
  missing?: string[];
  error?: string;
}

export interface MailTransportLike {
  sendMail: (options: {
    from: string;
    to: string;
    subject: string;
    text: string;
    html: string;
  }) => Promise<{ messageId?: string }>;
  close?: () => void;
}

export interface MailerDependencies {
  env?: Record<string, string | undefined>;
  logger?: MailerLogger;
  createTransport?: (config: MailerConfig) => MailTransportLike;
  recordHistory?: boolean;
}

function trimEnv(env: Record<string, string | undefined>, key: string): string {
  return (env[key] ?? "").trim();
}

function parsePort(raw: string): { port: number; valid: boolean } {
  if (!raw) return { port: DEFAULT_SMTP_PORT, valid: true };
  if (!/^\d+$/.test(raw)) return { port: DEFAULT_SMTP_PORT, valid: false };
  const parsed = Number.parseInt(raw, 10);
  if (parsed < 1 || parsed > 65535) return { port: DEFAULT_SMTP_PORT, valid: false };
  return { port: parsed, valid: true };
}

function parseSecure(raw: string, port: number): boolean {
  const lower = raw.toLowerCase();
  if (lower === "true" || lower === "1" || lower === "yes") return true;
  if (lower === "false" || lower === "0" || lower === "no") return false;
  return port === 465;
}

export function buildAppPublicUrl(rawBaseUrl?: string): string {
  const trimmed = (rawBaseUrl ?? "").trim();
  return (trimmed || DEFAULT_APP_PUBLIC_URL).replace(/\/+$/, "");
}

export function buildAdminPanelUrl(rawBaseUrl?: string): string {
  return `${buildAppPublicUrl(rawBaseUrl)}/?admin=pending`;
}

export function getMailerConfigStatus(
  env: Record<string, string | undefined> = process.env,
): MailerConfigStatus {
  const host = trimEnv(env, "SMTP_HOST");
  const portInfo = parsePort(trimEnv(env, "SMTP_PORT"));
  const secure = parseSecure(trimEnv(env, "SMTP_SECURE"), portInfo.port);
  const user = trimEnv(env, "SMTP_USER");
  const pass = trimEnv(env, "SMTP_PASS");
  const from = trimEnv(env, "MAIL_FROM") || user;
  const adminEmailRaw = trimEnv(env, "ADMIN_NOTIFY_EMAIL");
  const adminEmails = adminEmailRaw
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  const adminPanelUrl = buildAdminPanelUrl(trimEnv(env, "APP_PUBLIC_URL"));

  const missing: string[] = [];
  if (!host) missing.push("SMTP_HOST");
  if (!portInfo.valid) missing.push("SMTP_PORT");
  if (!adminEmails.length) missing.push("ADMIN_NOTIFY_EMAIL");
  if (!from) missing.push("MAIL_FROM");
  if (user && !pass) missing.push("SMTP_PASS");
  if (pass && !user) missing.push("SMTP_USER");

  return {
    configured: missing.length === 0,
    missing,
    host: host || null,
    port: portInfo.port,
    secure,
    hasAuth: Boolean(user && pass),
    from: from || null,
    adminEmail: adminEmails.length > 0 ? adminEmails.join(", ") : null,
    adminPanelUrl,
  };
}

function resolveMailerConfig(
  env: Record<string, string | undefined> = process.env,
): { config: MailerConfig | null; status: MailerConfigStatus } {
  const status = getMailerConfigStatus(env);
  if (!status.configured || !status.host || !status.from || !status.adminEmail) {
    return { config: null, status };
  }

  const user = trimEnv(env, "SMTP_USER") || null;
  const pass = trimEnv(env, "SMTP_PASS") || null;
  const adminEmails = status.adminEmail
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);

  return {
    status,
    config: {
      host: status.host,
      port: status.port,
      secure: status.secure,
      user,
      pass,
      from: status.from,
      adminEmails,
      adminPanelUrl: status.adminPanelUrl,
    },
  };
}

function createSmtpTransport(config: MailerConfig): Transporter {
  return nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth:
      config.user && config.pass
        ? { user: config.user, pass: config.pass }
        : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function formatMadridTimestamp(date: Date): string {
  return new Intl.DateTimeFormat("es-ES", {
    timeZone: "Europe/Madrid",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZoneName: "short",
  }).format(date);
}

export function buildNewUserEmailPayload(
  input: NewUserRegistrationEmailInput,
  adminPanelUrl: string,
): { subject: string; text: string; html: string } {
  const registeredAt = input.registeredAt ?? new Date();
  const formattedDate = formatMadridTimestamp(registeredAt);
  const accountType = input.isRelay ? "Radioenlace (Relay)" : "Usuario estándar";
  const safeCallsign = escapeHtml(input.callsign);
  const safeAccountType = escapeHtml(accountType);
  const safeDate = escapeHtml(formattedDate);
  const safeUrl = escapeHtml(adminPanelUrl);

  const subject = `[eqsoweb] Nuevo registro pendiente: ${input.callsign}`;

  const text = [
    "Se ha recibido una nueva solicitud de registro en eqsoweb.",
    "",
    `Indicativo: ${input.callsign}`,
    `Tipo de cuenta: ${accountType}`,
    ...(input.email ? [`Email del usuario: ${input.email}`] : []),
    `Fecha y hora: ${formattedDate}`,
    "Estado: Pendiente de aprobación",
    "",
    "Accede al panel de administración para aprobar o rechazar la solicitud:",
    adminPanelUrl,
  ].join("\n");

  const emailRowHtml = input.email
    ? `        <tr>
          <td style="padding:10px 14px;font-size:13px;color:#94a3b8;border-bottom:1px solid #1e293b;">Email</td>
          <td style="padding:10px 14px;font-size:14px;color:#f3efe6;border-bottom:1px solid #1e293b;">${escapeHtml(input.email)}</td>
        </tr>\n`
    : "";

  const html = `<!doctype html>
<html lang="es">
  <body style="margin:0;padding:24px;background-color:#0b1120;color:#f3efe6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
    <div style="max-width:520px;margin:0 auto;background-color:#111a2e;border:1px solid #24324d;border-radius:12px;padding:24px;">
      <p style="margin:0 0 8px;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#f58216;font-weight:700;">
        eqsoweb · Administración
      </p>
      <h1 style="margin:0 0 16px;font-size:20px;line-height:1.3;color:#f3efe6;">
        Nuevo registro pendiente de aprobación
      </h1>
      <p style="margin:0 0 18px;font-size:14px;line-height:1.5;color:#cbd5e1;">
        Un nuevo usuario se ha registrado en la aplicación web y está esperando revisión del administrador.
      </p>
      <table style="width:100%;border-collapse:collapse;margin:0 0 22px;background-color:#0b1120;border:1px solid #24324d;border-radius:8px;">
        <tr>
          <td style="padding:10px 14px;font-size:13px;color:#94a3b8;border-bottom:1px solid #1e293b;">Indicativo</td>
          <td style="padding:10px 14px;font-size:14px;color:#f3efe6;font-weight:700;border-bottom:1px solid #1e293b;">${safeCallsign}</td>
        </tr>
        <tr>
          <td style="padding:10px 14px;font-size:13px;color:#94a3b8;border-bottom:1px solid #1e293b;">Tipo de cuenta</td>
          <td style="padding:10px 14px;font-size:14px;color:#f3efe6;border-bottom:1px solid #1e293b;">${safeAccountType}</td>
        </tr>
${emailRowHtml}        <tr>
          <td style="padding:10px 14px;font-size:13px;color:#94a3b8;">Fecha y hora</td>
          <td style="padding:10px 14px;font-size:14px;color:#f3efe6;">${safeDate}</td>
        </tr>
      </table>
      <a href="${safeUrl}" style="display:inline-block;background-color:#f58216;color:#0b1120;text-decoration:none;font-weight:700;font-size:14px;padding:11px 18px;border-radius:8px;">
        Abrir panel de administración
      </a>
      <p style="margin:18px 0 0;font-size:12px;line-height:1.5;color:#94a3b8;word-break:break-all;">
        Enlace directo: <a href="${safeUrl}" style="color:#fb923c;">${safeUrl}</a>
      </p>
    </div>
  </body>
</html>`;

  return { subject, text, html };
}

export async function notifyAdminNewRegistration(
  input: NewUserRegistrationEmailInput,
  deps: MailerDependencies = {},
): Promise<MailSendResult> {
  const env = deps.env ?? process.env;
  const log = deps.logger ?? defaultLogger;
  const makeTransport = deps.createTransport ?? createSmtpTransport;
  const shouldRecord = deps.recordHistory !== false;

  const { config, status } = resolveMailerConfig(env);
  if (!config) {
    log.warn(
      { callsign: input.callsign, missing: status.missing },
      "Notificación por email omitida: configuración SMTP incompleta",
    );
    if (shouldRecord) {
      appendEmailHistory({
        kind: "admin_new_registration",
        callsign: input.callsign,
        to: status.adminEmail,
        outcome: "skipped",
        error: `Configuración SMTP incompleta: ${status.missing.join(", ")}`,
      });
    }
    return { sent: false, skipped: true, missing: status.missing };
  }

  const to = config.adminEmails.join(", ");
  let transport: MailTransportLike | null = null;
  try {
    transport = makeTransport(config);
    const payload = buildNewUserEmailPayload(input, config.adminPanelUrl);
    const info = await transport.sendMail({
      from: config.from,
      to,
      subject: payload.subject,
      text: payload.text,
      html: payload.html,
    });
    log.info(
      {
        callsign: input.callsign,
        to,
        messageId: info.messageId,
      },
      "Notificación de nuevo registro enviada al administrador",
    );
    if (shouldRecord) {
      appendEmailHistory({
        kind: "admin_new_registration",
        callsign: input.callsign,
        to,
        outcome: "sent",
        messageId: info.messageId,
      });
    }
    return { sent: true, messageId: info.messageId };
  } catch (err) {
    const errorMessage = sanitizeErrorMessage(
      err instanceof Error ? err.message : String(err),
      config.pass,
    );
    log.error(
      {
        err,
        callsign: input.callsign,
        host: config.host,
        port: config.port,
      },
      "Error al enviar notificación de nuevo registro al administrador",
    );
    if (shouldRecord) {
      appendEmailHistory({
        kind: "admin_new_registration",
        callsign: input.callsign,
        to,
        outcome: "failed",
        error: errorMessage,
      });
    }
    return { sent: false, error: errorMessage };
  } finally {
    transport?.close?.();
  }
}

export async function sendAdminTestEmail(
  deps: MailerDependencies = {},
): Promise<TestMailResult> {
  const env = deps.env ?? process.env;
  const log = deps.logger ?? defaultLogger;
  const makeTransport = deps.createTransport ?? createSmtpTransport;
  const shouldRecord = deps.recordHistory !== false;

  const { config, status } = resolveMailerConfig(env);
  if (!config) {
    const error = `Configuración SMTP incompleta. Faltan variables: ${status.missing.join(", ")}`;
    if (shouldRecord) {
      appendEmailHistory({
        kind: "admin_test",
        callsign: null,
        to: status.adminEmail,
        outcome: "skipped",
        error,
      });
    }
    return {
      ok: false,
      missing: status.missing,
      error,
    };
  }

  const now = formatMadridTimestamp(new Date());
  const to = config.adminEmails.join(", ");
  let transport: MailTransportLike | null = null;

  try {
    transport = makeTransport(config);
    const info = await transport.sendMail({
      from: config.from,
      to,
      subject: "[eqsoweb] Correo de prueba de notificaciones",
      text: [
        "Este es un correo de prueba enviado desde el panel de administración de eqsoweb.",
        "",
        `Fecha y hora: ${now}`,
        `Servidor SMTP: ${config.host}:${config.port}`,
        `Panel de administración: ${config.adminPanelUrl}`,
      ].join("\n"),
      html: `<!doctype html>
<html lang="es">
  <body style="margin:0;padding:24px;background-color:#0b1120;color:#f3efe6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
    <div style="max-width:520px;margin:0 auto;background-color:#111a2e;border:1px solid #24324d;border-radius:12px;padding:24px;">
      <p style="margin:0 0 8px;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#f58216;font-weight:700;">
        eqsoweb · Prueba de correo
      </p>
      <h1 style="margin:0 0 14px;font-size:19px;color:#f3efe6;">
        Configuración de correo verificada
      </h1>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.5;color:#cbd5e1;">
        El servidor ha enviado este mensaje de prueba correctamente. Recibirás aquí los avisos cuando se registren nuevos usuarios pendientes de aprobación.
      </p>
      <p style="margin:0 0 18px;font-size:13px;color:#94a3b8;">
        Fecha y hora: <strong style="color:#f3efe6;">${escapeHtml(now)}</strong><br/>
        Servidor SMTP: <strong style="color:#f3efe6;">${escapeHtml(config.host)}:${config.port}</strong>
      </p>
      <a href="${escapeHtml(config.adminPanelUrl)}" style="display:inline-block;background-color:#f58216;color:#0b1120;text-decoration:none;font-weight:700;font-size:14px;padding:10px 16px;border-radius:8px;">
        Ir al panel de administración
      </a>
    </div>
  </body>
</html>`,
    });

    log.info(
      { to, messageId: info.messageId, host: config.host, port: config.port },
      "Correo de prueba enviado correctamente al administrador",
    );
    if (shouldRecord) {
      appendEmailHistory({
        kind: "admin_test",
        callsign: null,
        to,
        outcome: "sent",
        messageId: info.messageId,
      });
    }
    return { ok: true, to, messageId: info.messageId };
  } catch (err) {
    const errorMessage = sanitizeErrorMessage(
      err instanceof Error ? err.message : String(err),
      config.pass,
    );
    log.error(
      { err, host: config.host, port: config.port },
      "Error al enviar correo de prueba al administrador",
    );
    if (shouldRecord) {
      appendEmailHistory({
        kind: "admin_test",
        callsign: null,
        to,
        outcome: "failed",
        error: errorMessage,
      });
    }
    return { ok: false, error: errorMessage };
  } finally {
    transport?.close?.();
  }
}

export function buildUserStatusEmailPayload(
  input: { callsign: string; status: "active" | "inactive"; reason?: string | null },
  appUrl: string,
): { subject: string; text: string; html: string } {
  const safeCallsign = escapeHtml(input.callsign);
  const safeUrl = escapeHtml(appUrl);
  const isApproved = input.status === "active";

  if (isApproved) {
    const subject = `[eqsoweb] Tu cuenta ${input.callsign} ha sido aprobada`;
    const text = [
      `Hola ${input.callsign},`,
      "",
      "Tu solicitud de registro en eqsoweb ha sido aprobada por el administrador.",
      "Ya puedes iniciar sesión con tu indicativo y contraseña en:",
      appUrl,
    ].join("\n");

    const html = `<!doctype html>
<html lang="es">
  <body style="margin:0;padding:24px;background-color:#0b1120;color:#f3efe6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
    <div style="max-width:520px;margin:0 auto;background-color:#111a2e;border:1px solid #24324d;border-radius:12px;padding:24px;">
      <p style="margin:0 0 8px;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#22c55e;font-weight:700;">
        eqsoweb · Cuenta aprobada
      </p>
      <h1 style="margin:0 0 16px;font-size:20px;line-height:1.3;color:#f3efe6;">
        Tu indicativo ${safeCallsign} ya está activo
      </h1>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.5;color:#cbd5e1;">
        El administrador ha aprobado tu registro en eqsoweb. Ya puedes iniciar sesión con tu indicativo y contraseña para acceder a las salas CB27.
      </p>
      <a href="${safeUrl}" style="display:inline-block;background-color:#f58216;color:#0b1120;text-decoration:none;font-weight:700;font-size:14px;padding:11px 18px;border-radius:8px;">
        Entrar en eqsoweb
      </a>
      <p style="margin:18px 0 0;font-size:12px;line-height:1.5;color:#94a3b8;word-break:break-all;">
        Enlace directo: <a href="${safeUrl}" style="color:#fb923c;">${safeUrl}</a>
      </p>
    </div>
  </body>
</html>`;

    return { subject, text, html };
  }

  const cleanReason =
    typeof input.reason === "string"
      ? input.reason.replace(/\s+/g, " ").trim().slice(0, 500)
      : "";
  const subject = `[eqsoweb] Solicitud de registro rechazada (${input.callsign})`;
  const textLines = [
    `Hola ${input.callsign},`,
    "",
    "Tu solicitud de registro en eqsoweb no ha sido aprobada por el administrador.",
  ];
  if (cleanReason) {
    textLines.push("", `Motivo indicado por el administrador: ${cleanReason}`);
  }
  textLines.push(
    "",
    "Si crees que se trata de un error, ponte en contacto con el administrador del servidor.",
  );
  const text = textLines.join("\n");

  const reasonHtmlBlock = cleanReason
    ? `<div style="margin:0 0 16px;padding:12px 14px;background-color:#1f1625;border:1px solid #7f1d1d;border-radius:8px;">
        <p style="margin:0 0 4px;font-size:11px;letter-spacing:0.06em;text-transform:uppercase;color:#fca5a5;font-weight:700;">Motivo</p>
        <p style="margin:0;font-size:13px;line-height:1.5;color:#f3efe6;">${escapeHtml(cleanReason)}</p>
      </div>`
    : "";

  const html = `<!doctype html>
<html lang="es">
  <body style="margin:0;padding:24px;background-color:#0b1120;color:#f3efe6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
    <div style="max-width:520px;margin:0 auto;background-color:#111a2e;border:1px solid #24324d;border-radius:12px;padding:24px;">
      <p style="margin:0 0 8px;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#f87171;font-weight:700;">
        eqsoweb · Solicitud rechazada
      </p>
      <h1 style="margin:0 0 16px;font-size:20px;line-height:1.3;color:#f3efe6;">
        Solicitud no aprobada para ${safeCallsign}
      </h1>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.5;color:#cbd5e1;">
        El administrador no ha aprobado tu solicitud de acceso a eqsoweb en este momento.
      </p>
      ${reasonHtmlBlock}
      <p style="margin:0;font-size:13px;line-height:1.5;color:#94a3b8;">
        Si crees que se trata de un error, ponte en contacto con el administrador del servidor.
      </p>
    </div>
  </body>
</html>`;

  return { subject, text, html };
}

export async function notifyUserStatusChange(
  input: UserStatusEmailInput,
  deps: MailerDependencies = {},
): Promise<MailSendResult> {
  const env = deps.env ?? process.env;
  const log = deps.logger ?? defaultLogger;
  const makeTransport = deps.createTransport ?? createSmtpTransport;
  const shouldRecord = deps.recordHistory !== false;
  const kind: EmailHistoryKind =
    input.status === "active" ? "user_approved" : "user_rejected";

  const { email, valid } = normalizeOptionalEmail(input.email);
  if (!email || !valid) {
    return { sent: false, skipped: true };
  }

  const status = getMailerConfigStatus(env);
  const smtpMissing = status.missing.filter((key) => key !== "ADMIN_NOTIFY_EMAIL");
  if (smtpMissing.length > 0 || !status.host || !status.from) {
    log.warn(
      { callsign: input.callsign, missing: smtpMissing },
      "Notificación de estado al usuario omitida: configuración SMTP incompleta",
    );
    if (shouldRecord) {
      appendEmailHistory({
        kind,
        callsign: input.callsign,
        to: email,
        outcome: "skipped",
        error: `Configuración SMTP incompleta: ${smtpMissing.join(", ")}`,
      });
    }
    return { sent: false, skipped: true, missing: smtpMissing };
  }

  const user = trimEnv(env, "SMTP_USER") || null;
  const pass = trimEnv(env, "SMTP_PASS") || null;
  const config: MailerConfig = {
    host: status.host,
    port: status.port,
    secure: status.secure,
    user,
    pass,
    from: status.from,
    adminEmails: [],
    adminPanelUrl: status.adminPanelUrl,
  };
  const appUrl = buildAppPublicUrl(trimEnv(env, "APP_PUBLIC_URL"));

  let transport: MailTransportLike | null = null;
  try {
    transport = makeTransport(config);
    const payload = buildUserStatusEmailPayload(
      { callsign: input.callsign, status: input.status, reason: input.reason },
      appUrl,
    );
    const info = await transport.sendMail({
      from: config.from,
      to: email,
      subject: payload.subject,
      text: payload.text,
      html: payload.html,
    });
    log.info(
      {
        callsign: input.callsign,
        to: email,
        status: input.status,
        messageId: info.messageId,
      },
      "Notificación de cambio de estado enviada al usuario",
    );
    if (shouldRecord) {
      appendEmailHistory({
        kind,
        callsign: input.callsign,
        to: email,
        outcome: "sent",
        messageId: info.messageId,
      });
    }
    return { sent: true, messageId: info.messageId };
  } catch (err) {
    const errorMessage = sanitizeErrorMessage(
      err instanceof Error ? err.message : String(err),
      config.pass,
    );
    log.error(
      {
        err,
        callsign: input.callsign,
        status: input.status,
        host: config.host,
        port: config.port,
      },
      "Error al enviar notificación de estado al usuario",
    );
    if (shouldRecord) {
      appendEmailHistory({
        kind,
        callsign: input.callsign,
        to: email,
        outcome: "failed",
        error: errorMessage,
      });
    }
    return { sent: false, error: errorMessage };
  } finally {
    transport?.close?.();
  }
}
