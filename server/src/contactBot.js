// The contact bot. A player writes to the bot, the owner gets the message in
// a private chat with the same bot, uses "Reply" on it, and the bot passes the
// answer to the player. The player never sees the owner's account.
//
// Nothing is stored: the player's chat id is the first thing in the message
// the owner gets, so answers still work after a server restart.

const config = require('./config');
const telegram = require('./telegram');

const PLAYER_ID = /^#id(\d+)/;
const MAX_TEXT_LENGTH = 3900; // Telegram allows 4096, the rest is for the header
const MINUTE_MS = 60_000;

// Messages per player in the current minute
let minuteStart = 0;
const sentThisMinute = new Map();

// Telegram repeats an update when the answer is late (the server was asleep)
const seenUpdates = new Set();

function isRepeated(updateId) {
  if (seenUpdates.has(updateId)) return true;
  seenUpdates.add(updateId);
  if (seenUpdates.size > 200) seenUpdates.delete(seenUpdates.values().next().value);
  return false;
}

function isTooOften(chatId) {
  const now = Date.now();
  if (now - minuteStart >= MINUTE_MS) {
    minuteStart = now;
    sentThisMinute.clear();
  }
  const count = (sentThisMinute.get(chatId) || 0) + 1;
  sentThisMinute.set(chatId, count);
  return count > config.CONTACT_MAX_PER_MINUTE;
}

function say(chatId, text) {
  return telegram.call('sendMessage', { chat_id: chatId, text });
}

async function handleOwner(message) {
  const ownerId = message.chat.id;
  const original = message.reply_to_message;
  const match = original?.from?.is_bot && PLAYER_ID.exec(original.text || '');
  if (!match) {
    await say(ownerId, 'To answer a player, use "Reply" on their message.');
    return;
  }
  const sent = await telegram.call('copyMessage', {
    chat_id: Number(match[1]),
    from_chat_id: ownerId,
    message_id: message.message_id,
  });
  await say(ownerId, sent.ok ? 'Sent ✓' : 'Not sent: the player may have blocked the bot.');
}

async function handlePlayer(message) {
  const chatId = message.chat.id;
  if (message.text?.startsWith('/start')) {
    await say(chatId, 'Hi! Write your message here, and the author of Battleship will answer you.');
    return;
  }
  if (!message.text) {
    await say(chatId, 'Please send text only.');
    return;
  }
  const name = message.from?.first_name || 'Player';
  const sent = await say(
    config.TELEGRAM_OWNER_ID,
    `#id${chatId} ${name}\n\n${message.text.slice(0, MAX_TEXT_LENGTH)}`,
  );
  await say(chatId, sent.ok ? 'Sent ✓' : 'Could not send it, please try again later.');
}

async function handleUpdate(update) {
  const message = update?.message;
  if (message?.chat?.type !== 'private' || isRepeated(update.update_id)) return;

  const chatId = message.chat.id;
  const isOwner = String(chatId) === config.TELEGRAM_OWNER_ID;
  if (!isOwner && isTooOften(chatId)) return;

  // Setup helper: shows the number to put into TELEGRAM_OWNER_ID
  if (message.text === '/id') await say(chatId, `Your id: ${chatId}`);
  else if (!config.TELEGRAM_OWNER_ID) await say(chatId, 'The bot is not ready yet.');
  else if (isOwner) await handleOwner(message);
  else await handlePlayer(message);
}

// Tells Telegram where to send new messages. Render sets the public address
// itself; on a local machine there is none, so the bot stays off.
async function start() {
  if (!config.TELEGRAM_BOT_TOKEN || !config.PUBLIC_URL) return;
  const result = await telegram.call('setWebhook', {
    url: `${config.PUBLIC_URL}/telegram`,
    secret_token: telegram.webhookSecret(),
    allowed_updates: ['message'],
  });
  if (result.ok) console.log('[telegram] contact bot is on');
}

module.exports = { handleUpdate, start };
