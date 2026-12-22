const { test } = require('node:test');
const assert = require('node:assert');

const alerts = require('../src/alerts');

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
