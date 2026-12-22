// Error alerts to a private Telegram channel. Every error is still logged to
// the console; if a bot token and chat id are set, a short message is also
// sent to Telegram. Throttled so a crash loop can never flood the channel.
// Nothing personal is ever sent: only the error type, stack, source and path.

const https = require('https');
const config = require('./config');

// When each error signature was last sent, and how many were sent this hour.
const lastSentBySignature = new Map();
let sentThisHour = 0;
let hourStart = Date.now();

// Totals for the stats summary (counted even when no Telegram token is set).
let serverErrors = 0;
let clientErrors = 0;

function shouldSkip(signature) {
  const now = Date.now();
  if (now - hourStart > 3_600_000) {
    hourStart = now;
    sentThisHour = 0;
  }
  if (sentThisHour >= config.ALERT_MAX_PER_HOUR) return true;
  const last = lastSentBySignature.get(signature) || 0;
  if (now - last < config.ALERT_MIN_INTERVAL_MS) return true;
  lastSentBySignature.set(signature, now);
  sentThisHour += 1;
  return false;
}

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

// source: 'server' | 'client'
function report(source, message, stack, extra) {
  if (source === 'client') clientErrors += 1;
  else serverErrors += 1;

  const firstLine = String(message || 'error').split('\n')[0].slice(0, 200);
  console.error(`[${source}-error] ${firstLine}${extra ? ` (${extra})` : ''}`);

  const signature = `${source}:${firstLine}`;
  if (shouldSkip(signature)) return;

  const lines = [`⚠ ${source} error`, firstLine];
  if (extra) lines.push(extra);
  if (stack) lines.push('', String(stack).slice(0, 1500));
  sendToTelegram(lines.join('\n'));
}

module.exports = {
  // A plain informational message (not an error), e.g. the session summary on
  // shutdown. Always logged; sent to Telegram too when configured. No throttle.
  sendInfo(text) {
    console.log(`[info] ${String(text).replace(/\n/g, ' | ')}`);
    sendToTelegram(text);
  },
  reportServerError(err, context) {
    report('server', (err && err.message) || err, err && err.stack, context);
  },
  // payload comes from the browser via POST /report (untrusted, already size-capped)
  reportClientError(payload) {
    const data = payload || {};
    const extra = [data.path && `path: ${data.path}`, data.where && `where: ${data.where}`]
      .filter(Boolean)
      .join(' · ');
    report('client', data.message, data.stack, extra);
  },
  errorCounts() {
    return { server: serverErrors, client: clientErrors };
  },
};
