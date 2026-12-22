// Battleship multiplayer server: one HTTP server with a WebSocket endpoint.
// The server owns both fleets and decides every shot; clients only get results.

const http = require('http');
const { WebSocketServer } = require('ws');
const config = require('./src/config');
const lobby = require('./src/lobby');
const alerts = require('./src/alerts');
const contactBot = require('./src/contactBot');
const telegram = require('./src/telegram');

// Comma-separated list of sites allowed to connect, e.g.
// "https://battleship-2kb1.vercel.app,http://localhost:3000". Empty = allow all.
const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

async function handleTelegramRequest(req, res) {
  const isFromTelegram =
    config.TELEGRAM_BOT_TOKEN &&
    req.headers['x-telegram-bot-api-secret-token'] === telegram.webhookSecret();
  if (!isFromTelegram) {
    res.writeHead(403);
    res.end();
    return;
  }
  try {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    // Answer first: Telegram repeats the request if it waits too long
    res.writeHead(200);
    res.end();
    await contactBot.handleUpdate(JSON.parse(Buffer.concat(chunks).toString('utf8')));
  } catch (err) {
    alerts.reportServerError(err, 'contact bot');
  }
}

const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('ok');
    return;
  }
  // The browser posts client-side errors here; they are logged and alerted
  // like server errors. Body is read as text to avoid a CORS preflight.
  if (req.url === '/report' && req.method === 'POST') {
    let body = '';
    let tooBig = false;
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 10_000) {
        tooBig = true;
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!tooBig) {
        try {
          alerts.reportClientError(JSON.parse(body));
        } catch {
          // ignore malformed reports
        }
      }
      res.writeHead(204);
      res.end();
    });
    return;
  }
  // Telegram sends messages for the contact bot here
  if (req.url === '/telegram' && req.method === 'POST') {
    handleTelegramRequest(req, res);
    return;
  }
  res.writeHead(404);
  res.end();
});

// A fatal listen error (for example the port is already in use) would
// otherwise be swallowed by the uncaughtException handler below and leave the
// process hanging. Log it and exit so the host can restart cleanly.
server.on('error', (err) => {
  console.error('[server] fatal error:', err.message);
  process.exit(1);
});

const wss = new WebSocketServer({ server, maxPayload: config.MAX_MESSAGE_BYTES });

// Open connections per IP address
const connectionsByIp = new Map();

// Simple counters for the logs (reset on every restart; Render Free also
// sleeps the server when nobody plays, which clears them).
const startedAt = Date.now();
let totalConnections = 0;
let peakOnline = 0;

function clientIp(req) {
  const fromProxy = req.headers[config.CLIENT_IP_HEADER];
  return (typeof fromProxy === 'string' && fromProxy.trim()) || req.socket.remoteAddress;
}

wss.on('connection', (ws, req) => {
  // First of all: a broken packet on a socket without this listener
  // (also one refused below) would crash the whole server
  ws.on('error', (err) => console.error('[ws] connection error:', err.message));

  const { origin } = req.headers;
  if (allowedOrigins.length && !allowedOrigins.includes(origin)) {
    console.warn(`[reject] origin not allowed: ${origin}`);
    ws.close(1008, 'origin not allowed');
    return;
  }

  // Limits against scripts that open many connections
  const ip = clientIp(req);
  const ipCount = connectionsByIp.get(ip) || 0;
  if (wss.clients.size > config.MAX_CONNECTIONS) {
    console.warn(`[reject] server full (${wss.clients.size} connections)`);
    ws.close(1013, 'server full');
    return;
  }
  if (ipCount >= config.MAX_CONNECTIONS_PER_IP) {
    console.warn(`[reject] too many connections from one IP (${ipCount})`);
    ws.close(1008, 'too many connections');
    return;
  }
  connectionsByIp.set(ip, ipCount + 1);

  totalConnections += 1;
  if (wss.clients.size > peakOnline) peakOnline = wss.clients.size;
  console.log(`[conn] connected (online: ${wss.clients.size})`);

  // A real client says "hello" at once; a silent connection is dropped.
  const helloTimer = setTimeout(() => {
    if (!ws.playerId) {
      console.warn('[reject] no hello in time');
      ws.close(1008, 'no hello');
    }
  }, config.HELLO_TIMEOUT_MS);

  // Message rate limit: too many messages in one second closes the connection
  let windowStart = Date.now();
  let messagesInWindow = 0;

  ws.isAlive = true;
  ws.on('pong', () => {
    ws.isAlive = true;
  });
  ws.on('message', (raw) => {
    const now = Date.now();
    if (now - windowStart >= 1000) {
      windowStart = now;
      messagesInWindow = 0;
    }
    messagesInWindow += 1;
    if (messagesInWindow > config.MAX_MESSAGES_PER_SECOND) {
      if (messagesInWindow === config.MAX_MESSAGES_PER_SECOND + 1) {
        console.warn('[reject] too many messages per second');
        ws.close(1008, 'too many messages');
      }
      return;
    }
    lobby.handleMessage(ws, raw);
  });
  ws.on('close', () => {
    clearTimeout(helloTimer);
    const left = (connectionsByIp.get(ip) || 1) - 1;
    if (left > 0) connectionsByIp.set(ip, left);
    else connectionsByIp.delete(ip);
    lobby.handleDisconnect(ws);
    console.log(`[conn] disconnected (online: ${wss.clients.size})`);
  });
});

// Drop connections that stopped answering (lost network, closed laptop).
const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, config.HEARTBEAT_INTERVAL_MS);

// A short usage summary for the shutdown and daily messages. Online only (the
// server never sees games against the computer). "uptime" says what period the
// numbers cover, since the counters reset whenever the instance restarts.
function sessionSummary(title) {
  const s = lobby.getStats();
  const e = alerts.errorCounts();
  const details = alerts.errorDetails();
  const uptimeMin = Math.round((Date.now() - startedAt) / 60_000);
  return [
    title,
    `peak online: ${peakOnline}`,
    `peak games at once: ${s.peakConcurrentGames}`,
    `players: ${s.totalPlayers}`,
    `games: ${s.gamesPlayed}`,
    `finished: ${s.gamesFinished}`,
    `fled: ${s.gamesFled}`,
    `left: ${s.gamesLeft}`,
    `avg game: ${s.avgGameSec}s`,
    `from queue: ${s.queueMatches}`,
    `from invite: ${s.inviteMatches}`,
    `nicks rejected: ${s.nicksRejected}`,
    `errors (server): ${e.server}`,
    `errors (client): ${e.client}`,
    `uptime: ${uptimeMin}min`,
    ...(details ? ['', 'errors:', details] : []),
  ].join('\n');
}

// A regular stats line so you can watch load in the hosting logs: how many
// players are online now, the peak since start, games finished, and so on.
const statsTimer = setInterval(() => {
  const s = lobby.getStats();
  const uptimeMin = Math.round((Date.now() - startedAt) / 60_000);
  console.log(
    `[stats] online=${wss.clients.size} peak=${peakOnline} ` +
      `games=${s.gamesPlayed} playing=${s.gamesInProgress} rooms=${s.rooms} ` +
      `queue=${s.inQueue} connections=${totalConnections} uptime=${uptimeMin}min`,
  );
}, config.STATS_INTERVAL_MS);
statsTimer.unref();

// Once a day, while the instance is awake and there was some activity, send the
// summary to Telegram so the channel slowly builds a usage history.
const dailySummaryTimer = setInterval(() => {
  if (totalConnections > 0) alerts.sendInfo(sessionSummary('📊 daily summary'));
}, config.DAILY_SUMMARY_INTERVAL_MS);
dailySummaryTimer.unref();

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
  clearInterval(heartbeat);
  clearInterval(statsTimer);
  clearInterval(dailySummaryTimer);

  alerts.sendInfo(sessionSummary('🛑 server stopping'));

  for (const ws of wss.clients) ws.close(1012, 'server restart');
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
