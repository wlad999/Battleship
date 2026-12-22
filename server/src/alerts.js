// Error handling for the server. Every error is always logged to the console
// (visible in the Render dashboard). Telegram is used only for errors, and
// only in two cases, so the channel never gets a message per error:
//   1. a spike — when many errors happen in a short window, one alert with
//      the count and the most frequent errors is sent right away;
//   2. the totals are part of the usage summary sent once a day and when the
//      server stops (see sendInfo, called from index.js).
// Nothing personal is ever sent: only the error type, source and path.

const config = require('./config');
const telegram = require('./telegram');

// Totals for the stats summary (counted even when no Telegram token is set).
let serverErrors = 0;
let clientErrors = 0;

// How many times each error happened since the start. The number of different
// errors is limited, because anyone can post to /report.
const MAX_DIFFERENT_ERRORS = 200;
const totals = new Map();

// Spike detection: recent errors ({ time, label }), and a cooldown so one
// spike does not send a stream of alerts.
let recentErrors = [];
let spikeCooldownUntil = 0;

const MAX_LABEL_LENGTH = 200;
const TOP_ERRORS = 5;

// The most frequent errors, one per line: "7 × [client] message (path: /)"
function topErrors(counts) {
  const sorted = [...counts].sort((a, b) => b[1] - a[1]);
  const lines = sorted.slice(0, TOP_ERRORS).map(([label, count]) => `${count} × ${label}`);
  if (sorted.length > TOP_ERRORS) lines.push(`and ${sorted.length - TOP_ERRORS} more kinds`);
  return lines.join('\n');
}

function addTo(counts, label) {
  counts.set(label, (counts.get(label) || 0) + 1);
}

function sendToTelegram(text) {
  if (!config.TELEGRAM_CHAT_ID) return;
  telegram.call('sendMessage', {
    chat_id: config.TELEGRAM_CHAT_ID,
    text,
    disable_web_page_preview: true,
  });
}

// Called on every error. Keeps a window of recent errors and sends a single
// Telegram alert when they cross the spike threshold.
function checkSpike(label) {
  const now = Date.now();
  const windowStart = now - config.ERROR_BURST_WINDOW_MS;
  recentErrors = recentErrors.filter((error) => error.time >= windowStart);
  recentErrors.push({ time: now, label });

  if (recentErrors.length >= config.ERROR_BURST_THRESHOLD && now >= spikeCooldownUntil) {
    const counts = new Map();
    for (const error of recentErrors) addTo(counts, error.label);
    const minutes = Math.round(config.ERROR_BURST_WINDOW_MS / 60_000);
    sendToTelegram(
      `⚠ error spike: ${recentErrors.length} errors in the last ${minutes} min\n\n${topErrors(counts)}`,
    );
    // Don't send another spike alert for one more window.
    spikeCooldownUntil = now + config.ERROR_BURST_WINDOW_MS;
    recentErrors = [];
  }
}

// source: 'server' | 'client'
function report(source, message, extra) {
  if (source === 'client') clientErrors += 1;
  else serverErrors += 1;

  const firstLine = String(message || 'error')
    .split('\n')[0]
    .slice(0, 200);
  console.error(`[${source}-error] ${firstLine}${extra ? ` (${extra})` : ''}`);

  const label = `[${source}] ${firstLine}${extra ? ` (${extra})` : ''}`.slice(0, MAX_LABEL_LENGTH);
  if (totals.has(label) || totals.size < MAX_DIFFERENT_ERRORS) addTo(totals, label);
  checkSpike(label);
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
  // The most frequent errors since the start, '' when there were none
  errorDetails() {
    return topErrors(totals);
  },
};
