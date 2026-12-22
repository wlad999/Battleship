// Text chat between the two players of a room.

const config = require('./config');
const { checkChatText } = require('./nick');
const { players, sendTo, displayName, roomOf, opponentOf } = require('./state');

function chat(player, { text }) {
  const room = roomOf(player);
  const opponent = room && opponentOf(room, player.id);
  if (!opponent) return;

  const now = Date.now();
  if (now - player.lastChatAt < config.CHAT_MIN_INTERVAL_MS) {
    sendTo(player, { type: 'error', code: 'chatTooFast' });
    return;
  }
  // Refused messages count too: the check is slow
  player.lastChatAt = now;
  const checked = checkChatText(text);
  if (!checked.ok) {
    sendTo(player, { type: 'chatRejected', reason: checked.reason });
    return;
  }
  const clean = checked.text;

  for (const pid of room.playerIds) {
    sendTo(players.get(pid), {
      type: 'chat',
      from: pid === player.id ? 'you' : 'opponent',
      nick: displayName(player),
      text: clean,
      at: now,
    });
  }
}

module.exports = { chat };
