// One place for all calls to the Telegram Bot API.

const crypto = require('crypto');
const config = require('./config');

// Never rejects: returns { ok: false } when Telegram refuses or is unreachable.
// Only the method name and the reason are logged, never the message text.
async function call(method, params) {
  if (!config.TELEGRAM_BOT_TOKEN) return { ok: false };
  try {
    const res = await fetch(`https://api.telegram.org/bot${config.TELEGRAM_BOT_TOKEN}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
      signal: AbortSignal.timeout(5000),
    });
    const data = await res.json();
    if (!data.ok) console.error(`[telegram] ${method} refused: ${data.description}`);
    return data;
  } catch (err) {
    console.error(`[telegram] ${method} failed: ${err.message}`);
    return { ok: false };
  }
}

// Telegram sends this value back with every webhook request, which proves that
// the request is really from Telegram. Made from the token, so there is no
// extra setting to fill in.
function webhookSecret() {
  return crypto.createHash('sha256').update(config.TELEGRAM_BOT_TOKEN).digest('hex');
}

module.exports = { call, webhookSecret };
