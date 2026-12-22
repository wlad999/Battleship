// Battleship multiplayer server: one HTTP server with a WebSocket endpoint.
// The server owns both fleets and decides every shot; clients only get results.

const http = require('http');
const { WebSocketServer } = require('ws');
const config = require('./src/config');
const lobby = require('./src/lobby');

// Comma-separated list of sites allowed to connect, e.g.
// "https://battleship-2kb1.vercel.app,http://localhost:3000". Empty = allow all.
const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('ok');
    return;
  }
  res.writeHead(404);
  res.end();
});

const wss = new WebSocketServer({ server, maxPayload: config.MAX_MESSAGE_BYTES });

// Open connections per IP address
const connectionsByIp = new Map();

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
    ws.close(1008, 'origin not allowed');
    return;
  }

  // Limits against scripts that open many connections
  const ip = clientIp(req);
  const ipCount = connectionsByIp.get(ip) || 0;
  if (wss.clients.size > config.MAX_CONNECTIONS) {
    ws.close(1013, 'server full');
    return;
  }
  if (ipCount >= config.MAX_CONNECTIONS_PER_IP) {
    ws.close(1008, 'too many connections');
    return;
  }
  connectionsByIp.set(ip, ipCount + 1);

  // A real client says "hello" at once; a silent connection is dropped.
  const helloTimer = setTimeout(() => {
    if (!ws.playerId) ws.close(1008, 'no hello');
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

server.listen(config.PORT, () => {
  console.log(`[server] listening on port ${config.PORT}`);
});

// On restart/deploy tell clients the server is going away (code 1012).
function shutdown() {
  clearInterval(heartbeat);
  for (const ws of wss.clients) ws.close(1012, 'server restart');
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
