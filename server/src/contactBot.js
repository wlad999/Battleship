// The contact bot. A player writes to the bot, the owner gets the message in
// a private chat with the same bot, uses "Reply" on it, and the bot passes the
// answer to the player. The player never sees the owner's account.
//
// Nothing is stored: the player's chat id is the first thing in the message
// the owner gets, so answers still work after a server restart.

const config = require('./config');
const telegram = require('./telegram');

const PLAYER_ID = /^#id(\d+)/;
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

function countMessage(chatId) {
  const now = Date.now();
  if (now - minuteStart >= MINUTE_MS) {
    minuteStart = now;
    sentThisMinute.clear();
  }
  const count = (sentThisMinute.get(chatId) || 0) + 1;
  sentThisMinute.set(chatId, count);
  return count;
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

// First line: "#id123 Ann Lee @ann_lee". The name opens the player's profile,
// also for players without a username.
function sendToOwner(message) {
  const { from, chat, text } = message;
  const name = [from.first_name, from.last_name].filter(Boolean).join(' ');
  const idPart = `#id${chat.id} `;
  const username = from.username ? ` @${from.username}` : '';
  return telegram.call('sendMessage', {
    chat_id: config.TELEGRAM_OWNER_ID,
    text: `${idPart}${name}${username}\n\n${text}`,
    entities: [
      { type: 'text_mention', offset: idPart.length, length: name.length, user: { id: from.id } },
    ],
  });
}

async function handlePlayer(message) {
  const chatId = message.chat.id;
  if (message.text?.startsWith('/start')) {
    await say(
      chatId,
      'Hi! Write your message here, and the author of Battleship will answer you.\n\n' +
        `Text only, up to ${config.CONTACT_MAX_LENGTH} characters, ` +
        `${config.CONTACT_MAX_PER_MINUTE} messages per minute.`,
    );
    return;
  }
  if (!message.text) {
    await say(chatId, 'Please send text only.');
    return;
  }
  if (message.text.length > config.CONTACT_MAX_LENGTH) {
    await say(
      chatId,
      `Not sent: the message is too long (${message.text.length} characters, the limit is ${config.CONTACT_MAX_LENGTH}).`,
    );
    return;
  }
  const sent = await sendToOwner(message);
  await say(chatId, sent.ok ? 'Sent ✓' : 'Could not send it, please try again later.');
}

async function handleUpdate(update) {
  const message = update?.message;
  if (message?.chat?.type !== 'private' || isRepeated(update.update_id)) return;

  const chatId = message.chat.id;
  const isOwner = String(chatId) === config.TELEGRAM_OWNER_ID;
  if (!isOwner) {
    const extra = countMessage(chatId) - config.CONTACT_MAX_PER_MINUTE;
    // Say it once, then stay silent until the minute is over
    if (extra === 1) {
      await say(
        chatId,
        `Not sent: the limit is ${config.CONTACT_MAX_PER_MINUTE} messages per minute. Please wait a minute and send it again.`,
      );
    }
    if (extra > 0) return;
  }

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
