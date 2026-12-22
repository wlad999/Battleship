const { test } = require('node:test');
const assert = require('node:assert');

const alerts = require('../src/alerts');
const config = require('../src/config');
const telegram = require('../src/telegram');

// Capture console.error around a call (alerts always logs, with or without a
// Telegram token configured).
function captureError(fn) {
  const original = console.error;
  let logged = '';
  console.error = (...args) => {
    logged += args.join(' ') + '\n';
  };
  try {
    fn();
  } finally {
    console.error = original;
  }
  return logged;
}

test('reportClientError logs the error without a Telegram token', () => {
  const logged = captureError(() =>
    alerts.reportClientError({ message: 'client boom', path: '/game' }),
  );
  assert.match(logged, /\[client-error\]/);
  assert.match(logged, /client boom/);
  assert.match(logged, /path: \/game/);
});

test('reportServerError logs the error and context', () => {
  const logged = captureError(() =>
    alerts.reportServerError(new Error('server boom'), 'handling "shoot"'),
  );
  assert.match(logged, /\[server-error\]/);
  assert.match(logged, /server boom/);
  assert.match(logged, /handling "shoot"/);
});

test('a malformed client payload does not throw', () => {
  assert.doesNotThrow(() => alerts.reportClientError(undefined));
  assert.doesNotThrow(() => alerts.reportClientError(null));
});

test('errorCounts tracks server and client errors', () => {
  const before = alerts.errorCounts();
  alerts.reportServerError(new Error('count me'));
  alerts.reportClientError({ message: 'count me too' });
  const after = alerts.errorCounts();
  assert.ok(after.server > before.server);
  assert.ok(after.client > before.client);
});

test('a burst of errors is handled without throwing', () => {
  const before = alerts.errorCounts();
  captureError(() => {
    for (let i = 0; i < 15; i += 1) alerts.reportServerError(new Error(`spike ${i}`));
  });
  const after = alerts.errorCounts();
  assert.strictEqual(after.server - before.server, 15);
});

test('a spike alert and the totals say which errors happened and how often', () => {
  const sent = [];
  const originalCall = telegram.call;
  const originalNow = Date.now;
  telegram.call = async (method, params) => sent.push(params.text);
  config.TELEGRAM_CHAT_ID = '1';
  // Step over the cooldown left by the tests above
  Date.now = () => originalNow() + 2 * config.ERROR_BURST_WINDOW_MS;
  try {
    captureError(() => {
      for (let i = 0; i < 7; i += 1) alerts.reportClientError({ message: 'often', path: '/' });
      for (let i = 0; i < 3; i += 1)
        alerts.reportServerError(new Error('rare'), 'handling "shoot"');
    });
  } finally {
    telegram.call = originalCall;
    Date.now = originalNow;
    config.TELEGRAM_CHAT_ID = '';
  }
  assert.strictEqual(sent.length, 1);
  assert.match(sent[0], /10 errors[^]*7 × \[client\] often \(path: \/\)\n3 × \[server\] rare/);
  assert.match(alerts.errorDetails(), /7 × \[client\] often/);
});

test('sendInfo logs the summary on one line', () => {
  const original = console.log;
  let logged = '';
  console.log = (...args) => {
    logged += args.join(' ');
  };
  try {
    alerts.sendInfo('server stopping\npeak online: 3');
  } finally {
    console.log = original;
  }
  assert.match(logged, /\[info\]/);
  assert.match(logged, /peak online: 3/);
  assert.doesNotMatch(logged, /\n/);
});
