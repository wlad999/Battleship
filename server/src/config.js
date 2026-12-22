// Server settings. Every value can be changed with an environment variable
// (for example in the Render dashboard) without touching the code.

function readNumber(name, fallback) {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

module.exports = {
  // Render sets PORT itself; locally the server runs on 8080.
  PORT: readNumber('PORT', 8080),
  // How long a disconnected player can come back before the opponent wins.
  RECONNECT_TIMEOUT_MS: readNumber('RECONNECT_TIMEOUT_MS', 60_000),
  // The same for a player who waits for a friend: a phone drops the
  // connection while the link is being sent in a messenger.
  INVITE_TIMEOUT_MS: readNumber('INVITE_TIMEOUT_MS', 30 * 60_000),
  // How often the server checks that connections are still alive.
  HEARTBEAT_INTERVAL_MS: readNumber('HEARTBEAT_INTERVAL_MS', 10_000),
  // Time to place ships; then the game starts with the current placement.
  PLACEMENT_TIMEOUT_MS: readNumber('PLACEMENT_TIMEOUT_MS', 60_000),
  // Extra wait for a placement that is late (slow network) before the
  // server places the ships itself.
  PLACEMENT_GRACE_MS: readNumber('PLACEMENT_GRACE_MS', 5_000),
  // Time for one shot, then a "last chance" of the same kind; after that the
  // player who did not shoot loses (fled the battlefield).
  TURN_TIMEOUT_MS: readNumber('TURN_TIMEOUT_MS', 30_000),
  LAST_CHANCE_MS: readNumber('LAST_CHANCE_MS', 30_000),
  // After a game ends the room is closed if nobody starts a rematch.
  END_IDLE_TIMEOUT_MS: readNumber('END_IDLE_TIMEOUT_MS', 5 * 60_000),
  CHAT_MAX_LENGTH: readNumber('CHAT_MAX_LENGTH', 200),
  // Minimal pause between two chat messages from one player.
  CHAT_MIN_INTERVAL_MS: readNumber('CHAT_MIN_INTERVAL_MS', 500),
  NICK_MAX_LENGTH: readNumber('NICK_MAX_LENGTH', 20),
  // A waiting player who is busy with a CPU battle gets this long to accept
  // an opponent from the queue.
  CONFIRM_TIMEOUT_MS: readNumber('CONFIRM_TIMEOUT_MS', 15_000),
  // Optional: a Google AI Studio key turns on the Gemini nickname check.
  // Without it only the local checks (letters, word list) are used.
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',
  GEMINI_MODEL: process.env.GEMINI_MODEL || 'gemini-2.5-flash-lite',
  // Gemini answer wait; after it the nickname is accepted as is.
  GEMINI_TIMEOUT_MS: readNumber('GEMINI_TIMEOUT_MS', 2_000),
  // Protection against scripts that flood the server.
  MAX_CONNECTIONS: readNumber('MAX_CONNECTIONS', 1000),
  MAX_CONNECTIONS_PER_IP: readNumber('MAX_CONNECTIONS_PER_IP', 30),
  MAX_MESSAGES_PER_SECOND: readNumber('MAX_MESSAGES_PER_SECOND', 20),
  // A connection that does not say "hello" in time is closed.
  HELLO_TIMEOUT_MS: readNumber('HELLO_TIMEOUT_MS', 10_000),
  // Header with the real player IP behind the hosting proxy (Render sits
  // behind Cloudflare, which sets True-Client-IP). Without it the socket
  // address is used.
  CLIENT_IP_HEADER: (process.env.CLIENT_IP_HEADER || 'true-client-ip').toLowerCase(),
  // Largest message the server accepts, in bytes.
  MAX_MESSAGE_BYTES: readNumber('MAX_MESSAGE_BYTES', 16 * 1024),
  // How often the server prints a stats line to the log.
  STATS_INTERVAL_MS: readNumber('STATS_INTERVAL_MS', 5 * 60_000),
  // Optional error alerts to a private Telegram channel. Without a token and
  // chat id the server only logs errors to the console (no alerts are sent).
  TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN || '',
  TELEGRAM_CHAT_ID: process.env.TELEGRAM_CHAT_ID || '',
  // Contact bot (same token): the Telegram id of the person who gets messages
  // from players. Send /id to the bot to see yours.
  TELEGRAM_OWNER_ID: process.env.TELEGRAM_OWNER_ID || '',
  // Messages one player can send to the contact bot per minute.
  CONTACT_MAX_PER_MINUTE: readNumber('CONTACT_MAX_PER_MINUTE', 5),
  // Longest message a player can send to the contact bot (about 8 lines).
  CONTACT_MAX_LENGTH: readNumber('CONTACT_MAX_LENGTH', 500),
  // Public address of this server; Render sets it itself.
  PUBLIC_URL: process.env.RENDER_EXTERNAL_URL || '',
  // Error spike alert: if this many errors happen within the window, one
  // Telegram alert with the count is sent (and not repeated for one window).
  ERROR_BURST_THRESHOLD: readNumber('ERROR_BURST_THRESHOLD', 10),
  ERROR_BURST_WINDOW_MS: readNumber('ERROR_BURST_WINDOW_MS', 5 * 60_000),
  // Client error reports accepted from one IP address within the same window.
  // Lower than the threshold, so one person alone cannot cause an alert.
  MAX_REPORTS_PER_IP: readNumber('MAX_REPORTS_PER_IP', 5),
  // How often to send a short usage summary (only if there was activity, and
  // only while the instance stays awake — Render free sleeps when idle).
  DAILY_SUMMARY_INTERVAL_MS: readNumber('DAILY_SUMMARY_INTERVAL_MS', 24 * 60 * 60_000),
};
