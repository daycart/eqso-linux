import http from "http";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import app from "./app";
import { logger } from "./lib/logger";
import { startTcpServer } from "./eqso/tcp-server";
import { startWsBridge } from "./eqso/ws-bridge";
import { startRelayWsNotifier } from "./eqso/relay-ws-notifier";
import { seedServers } from "./lib/seedServers";
import { moderationManager } from "./eqso/moderation-manager";
import { relayManager } from "./eqso/relay-manager";
import { startBulletinScheduler } from "./lib/bulletins/scheduler";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const httpServer = http.createServer(app);

const wsBridge = startWsBridge();
const wsRelay = startRelayWsNotifier();

httpServer.on("upgrade", (req, socket, head) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  const pathname = url.pathname;

  if (pathname === "/ws") {
    wsBridge.handleUpgrade(req, socket, head, (ws) => {
      wsBridge.emit("connection", ws, req);
    });
  } else if (pathname === "/ws-relay") {
    wsRelay.handleUpgrade(req, socket, head, (ws) => {
      wsRelay.emit("connection", ws, req);
    });
  } else {
    socket.destroy();
  }
});

db.execute(sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS email VARCHAR(255)`)
  .catch((err) => logger.warn({ err }, "ensure users.email column failed (non-fatal)"));
seedServers().catch((err) => logger.warn({ err }, "seedServers failed (non-fatal)"));
moderationManager.loadBans().catch((err) => logger.warn({ err }, "moderationManager.loadBans failed (non-fatal)"));
relayManager.init().catch((err) => logger.warn({ err }, "relayManager.init failed (non-fatal)"));
startBulletinScheduler().catch(err => logger.error({ err }, "Programador de boletines deshabilitado por error de inicialización"));

httpServer.listen(port, (err?: Error) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }
  logger.info({ port }, "HTTP + WebSocket server listening");
});

const EQSO_TCP_PORT = Number(process.env.EQSO_TCP_PORT ?? 2171);
startTcpServer(EQSO_TCP_PORT);

// Also listen on 8008 (ASORAPA-compatible port) so clients configured
// for that port can connect alongside the standard eQSO 2171 port.
const EQSO_TCP_PORT_ALT = Number(process.env.EQSO_TCP_PORT_ALT ?? 8008);
if (EQSO_TCP_PORT_ALT !== EQSO_TCP_PORT) {
  startTcpServer(EQSO_TCP_PORT_ALT);
}
