// Battleship multiplayer server: one HTTP server with a WebSocket endpoint.
// The server owns both fleets and decides every shot; clients only get results.
// This file only starts and stops it.

const http = require('http');
const config = require('./src/config');
const { allowedOrigins } = require('./src/access');
const alerts = require('./src/alerts');
const { openWebSocket } = require('./src/connections');
const contactBot = require('./src/contactBot');
const { handleRequest } = require('./src/http');
const { sessionSummary, startReports } = require('./src/usage');

const server = http.createServer(handleRequest);

// A fatal listen error (for example the port is already in use) would
// otherwise be swallowed by the uncaughtException handler below and leave the
// process hanging. Log it and exit so the host can restart cleanly.
server.on('error', (err) => {
  console.error('[server] fatal error:', err.message);
  process.exit(1);
});

const connections = openWebSocket(server);
startReports(connections.online);

server.listen(config.PORT, () => {
  console.log(`[server] listening on port ${config.PORT}`);
  contactBot.start();
  console.log(
    `[server] limits: max ${config.MAX_CONNECTIONS} connections, ` +
      `${config.MAX_CONNECTIONS_PER_IP}/IP, ` +
      `${config.MAX_MESSAGES_PER_SECOND} msg/s; ` +
      `origins: ${allowedOrigins.length ? allowedOrigins.join(', ') : 'any'}; ` +
      `nickname check: ${config.GEMINI_API_KEY ? 'local + Gemini' : 'local only'}`,
  );
});

// On restart/deploy tell clients the server is going away (code 1012).
// Render sends SIGTERM before a deploy or before putting a free instance to
// sleep, so this is also where we send a session summary — in Telegram it
// becomes a bit of history that survives the counters being reset on sleep.
function shutdown() {
  alerts.sendInfo(sessionSummary('🛑 server stopping'));

  connections.close();
  server.close();
  // Give the summary a moment to reach Telegram, then exit.
  setTimeout(() => process.exit(0), 2000);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

// Catch-all so one unexpected error is logged and alerted instead of taking
// the whole server (and every running game) down. The process keeps running.
process.on('unhandledRejection', (reason) => {
  alerts.reportServerError(reason instanceof Error ? reason : new Error(String(reason)));
});
process.on('uncaughtException', (err) => {
  alerts.reportServerError(err, 'uncaughtException');
});
