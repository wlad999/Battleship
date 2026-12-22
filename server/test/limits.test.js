// Flood protection: connections per IP, message rate, silent connections.

const test = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const path = require('node:path');
const WebSocket = require('ws');

const PORT = 18081;
const URL = `ws://localhost:${PORT}`;
let serverProcess;

test.before(async () => {
  serverProcess = spawn(process.execPath, [path.join(__dirname, '..', 'index.js')], {
    env: {
      ...process.env,
      PORT: String(PORT),
      MAX_CONNECTIONS_PER_IP: '3',
      MAX_MESSAGES_PER_SECOND: '5',
      HELLO_TIMEOUT_MS: '300',
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  await new Promise((resolve) => {
    serverProcess.stdout.on('data', (chunk) => {
      if (String(chunk).includes('listening')) resolve();
    });
  });
});

test.after(() => serverProcess.kill());

// Opens a socket and resolves with the close code (or 'open' if still open after ms)
function openSocket(headers = {}) {
  const ws = new WebSocket(URL, { headers });
  ws.closed = new Promise((resolve) => ws.on('close', (code) => resolve(code)));
  return new Promise((resolve) => ws.on('open', () => resolve(ws)));
}

const stillOpen = (ws, ms) =>
  Promise.race([ws.closed, new Promise((r) => setTimeout(() => r('open'), ms))]);

test('too many connections from one IP are refused', async () => {
  const sockets = [];
  for (let i = 0; i < 3; i++) sockets.push(await openSocket());
  for (const ws of sockets) ws.send(JSON.stringify({ type: 'hello', playerId: `limit-ip-${i()}` }));
  const extra = await openSocket();
  assert.strictEqual(await extra.closed, 1008);
  // Another IP behind the proxy header is still welcome
  const other = await openSocket({ 'True-Client-IP': '203.0.113.7' });
  assert.strictEqual(await stillOpen(other, 100), 'open');
  // A closed connection frees its place
  sockets[0].close();
  await sockets[0].closed;
  const again = await openSocket();
  assert.strictEqual(await stillOpen(again, 100), 'open');
  for (const ws of [...sockets, other, again]) ws.close();
});

let n = 0;
function i() {
  n += 1;
  return `${process.pid}-${n}`;
}

test('silent connection is closed; one with hello stays', async () => {
  const silent = await openSocket();
  const talking = await openSocket();
  talking.send(JSON.stringify({ type: 'hello', playerId: `limit-hello-${i()}` }));
  assert.strictEqual(await silent.closed, 1008);
  assert.strictEqual(await stillOpen(talking, 100), 'open');
  talking.close();
});

test('message flood closes the connection', async () => {
  const ws = await openSocket();
  ws.send(JSON.stringify({ type: 'hello', playerId: `limit-flood-${i()}` }));
  for (let k = 0; k < 10; k++) ws.send(JSON.stringify({ type: 'ping' }));
  assert.strictEqual(await ws.closed, 1008);
});

test('a broken packet on a refused connection does not stop the server', async () => {
  const sockets = [];
  for (let k = 0; k < 3; k++) sockets.push(await openSocket());
  const refused = await openSocket();
  // bytes that are not a WebSocket frame
  refused._socket.write(Buffer.from([0xff, 0xff, 0xff, 0xff]));
  await refused.closed;
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.strictEqual(serverProcess.exitCode, null);
  for (const ws of sockets) ws.close();
});
