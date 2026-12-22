// WebSocket connections: who may connect, limits against floods, and dropping
// the dead ones. The messages themselves go to the lobby.

const { WebSocketServer } = require('ws');
const config = require('./config');
const { isOriginAllowed, clientIp } = require('./access');
const lobby = require('./lobby');
const { counters } = require('./stats');

// Open connections per IP address
const connectionsByIp = new Map();

// Message rate limit: too many messages in one second closes the connection
function messageLimiter(ws) {
  let windowStart = Date.now();
  let messagesInWindow = 0;

  return function isTooFast() {
    const now = Date.now();
    if (now - windowStart >= 1000) {
      windowStart = now;
      messagesInWindow = 0;
    }
    messagesInWindow += 1;
    if (messagesInWindow === config.MAX_MESSAGES_PER_SECOND + 1) {
      console.warn('[reject] too many messages per second');
      ws.close(1008, 'too many messages');
    }
    return messagesInWindow > config.MAX_MESSAGES_PER_SECOND;
  };
}

function handleConnection(wss, ws, req) {
  // First of all: a broken packet on a socket without this listener
  // (also one refused below) would crash the whole server
  ws.on('error', (err) => console.error('[ws] connection error:', err.message));

  const { origin } = req.headers;
  if (!isOriginAllowed(origin)) {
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

  counters.connections += 1;
  if (wss.clients.size > counters.peakOnline) counters.peakOnline = wss.clients.size;
  console.log(`[conn] connected (online: ${wss.clients.size})`);

  // A real client says "hello" at once; a silent connection is dropped.
  const helloTimer = setTimeout(() => {
    if (!ws.playerId) {
      console.warn('[reject] no hello in time');
      ws.close(1008, 'no hello');
    }
  }, config.HELLO_TIMEOUT_MS);

  const isTooFast = messageLimiter(ws);
  ws.isAlive = true;
  ws.on('pong', () => {
    ws.isAlive = true;
  });
  ws.on('message', (raw) => {
    if (isTooFast()) return;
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
}

// Drop connections that stopped answering (lost network, closed laptop).
function checkAlive(wss) {
  for (const ws of wss.clients) {
    if (!ws.isAlive) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}

function openWebSocket(server) {
  const wss = new WebSocketServer({ server, maxPayload: config.MAX_MESSAGE_BYTES });
  wss.on('connection', (ws, req) => handleConnection(wss, ws, req));
  const heartbeat = setInterval(() => checkAlive(wss), config.HEARTBEAT_INTERVAL_MS);

  return {
    online: () => wss.clients.size,
    // Tells every client that the server is going away (code 1012)
    close() {
      clearInterval(heartbeat);
      for (const ws of wss.clients) ws.close(1012, 'server restart');
    },
  };
}

module.exports = { openWebSocket };
