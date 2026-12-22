// Error handling for the server. Every error is always logged to the console
// (visible in the Render dashboard). Telegram is used only for errors, and
// only in two cases, so the channel never gets a message per error:
//   1. a spike — when many errors happen in a short window, one alert with
//      the count is sent right away;
//   2. the totals are part of the usage summary sent once a day and when the
//      server stops (see sendInfo, called from index.js).
// Nothing personal is ever sent: only the error type, source and path.

const https = require('https');
const config = require('./config');

// Totals for the stats summary (counted even when no Telegram token is set).
let serverErrors = 0;
let clientErrors = 0;

// Spike detection: timestamps of recent errors, and a cooldown so one spike
// does not send a stream of alerts.
let recentErrorTimes = [];
let spikeCooldownUntil = 0;

function sendToTelegram(text) {
  const token = config.TELEGRAM_BOT_TOKEN;
  const chatId = config.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return;

  const body = JSON.stringify({
    chat_id: chatId,
    text,
    disable_web_page_preview: true,
  });
  const req = https.request(
    {
      hostname: 'api.telegram.org',
      path: `/bot${token}/sendMessage`,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
      },
      timeout: 5000,
    },
    (res) => res.resume(),
  );
  req.on('error', (err) => console.error('[alerts] telegram send failed:', err.message));
  req.on('timeout', () => req.destroy());
  req.end(body);
}

// Called on every error. Keeps a window of recent error times and sends a
// single Telegram alert when they cross the spike threshold.
function checkSpike() {
  const now = Date.now();
  const windowStart = now - config.ERROR_BURST_WINDOW_MS;
  recentErrorTimes = recentErrorTimes.filter((t) => t >= windowStart);
  recentErrorTimes.push(now);

  if (recentErrorTimes.length >= config.ERROR_BURST_THRESHOLD && now >= spikeCooldownUntil) {
    const count = recentErrorTimes.length;
    const minutes = Math.round(config.ERROR_BURST_WINDOW_MS / 60_000);
    sendToTelegram(`⚠ error spike: ${count} errors in the last ${minutes} min`);
    // Don't send another spike alert for one more window.
    spikeCooldownUntil = now + config.ERROR_BURST_WINDOW_MS;
    recentErrorTimes = [];
  }
}

// source: 'server' | 'client'
function report(source, message, extra) {
  if (source === 'client') clientErrors += 1;
  else serverErrors += 1;

  const firstLine = String(message || 'error').split('\n')[0].slice(0, 200);
  console.error(`[${source}-error] ${firstLine}${extra ? ` (${extra})` : ''}`);

  checkSpike();
}

module.exports = {
  // A plain informational message (not an error), e.g. the usage summary sent
  // once a day and when the server stops. Always logged; sent to Telegram too
  // when a token is configured.
  sendInfo(text) {
    console.log(`[info] ${String(text).replace(/\n/g, ' | ')}`);
    sendToTelegram(text);
  },
  reportServerError(err, context) {
    report('server', (err && err.message) || err, context);
  },
  // payload comes from the browser via POST /report (untrusted, already size-capped)
  reportClientError(payload) {
    const data = payload || {};
    const extra = [data.path && `path: ${data.path}`, data.where && `where: ${data.where}`]
      .filter(Boolean)
      .join(' · ');
    report('client', data.message, extra);
  },
  errorCounts() {
    return { server: serverErrors, client: clientErrors };
  },
};
