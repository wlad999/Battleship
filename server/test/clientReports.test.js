// POST /report is public: only the game's site may use it, a few times per IP.

const test = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const path = require('node:path');

const PORT = 18082;
const SITE = 'https://game.example';
let serverProcess;
let log = '';

test.before(async () => {
  serverProcess = spawn(process.execPath, [path.join(__dirname, '..', 'index.js')], {
    env: {
      ...process.env,
      PORT: String(PORT),
      ALLOWED_ORIGINS: SITE,
      MAX_REPORTS_PER_IP: '2',
      TELEGRAM_BOT_TOKEN: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  serverProcess.stderr.on('data', (chunk) => {
    log += chunk;
  });
  await new Promise((resolve) => {
    serverProcess.stdout.on('data', (chunk) => {
      if (String(chunk).includes('listening')) resolve();
    });
  });
});

test.after(() => serverProcess.kill());

async function report(message, { origin = SITE, ip }) {
  const res = await fetch(`http://localhost:${PORT}/report`, {
    method: 'POST',
    headers: { Origin: origin, 'True-Client-IP': ip },
    body: JSON.stringify({ message }),
  });
  return res.status;
}

test('a report from another site is refused and not logged', async () => {
  assert.strictEqual(
    await report('from elsewhere', { origin: 'https://evil.example', ip: '203.0.113.1' }),
    403,
  );
  assert.ok(!log.includes('from elsewhere'));
});

test('one IP gets a few reports, other players are not affected', async () => {
  assert.strictEqual(await report('first', { ip: '203.0.113.2' }), 204);
  assert.strictEqual(await report('second', { ip: '203.0.113.2' }), 204);
  assert.strictEqual(await report('third', { ip: '203.0.113.2' }), 429);
  assert.strictEqual(await report('other player', { ip: '203.0.113.3' }), 204);
  assert.ok(log.includes('first') && log.includes('other player'));
  assert.ok(!log.includes('third'));
});
