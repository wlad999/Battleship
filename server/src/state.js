// Everything the server remembers: players and rooms, plus the small helpers
// that find them and send messages. All in memory; a restart ends every game.

const { autoNick } = require('./nick');

// player: { id, nick, ws, roomId, lastChatAt, leaveTimer, busy }
// busy: fighting the CPU; a match from the queue must be accepted
const players = new Map();
// room: { id, playerIds, status, boards, turn, winner, shots, rematch, timer, score }
// timer: { kind: 'confirm' | 'placing' | 'turn' | 'lastChance' | 'idle', deadline, handle } or null
// status: 'waiting' (link created, nobody joined) or 'confirming' (queue match,
// the waiting player must accept) -> 'placing' -> 'playing' -> 'over'
const rooms = new Map();

const ACTIVE_STATUSES = ['placing', 'playing'];

function send(ws, message) {
  if (ws && ws.readyState === ws.OPEN) ws.send(JSON.stringify(message));
}

function sendTo(player, message) {
  if (player) send(player.ws, message);
}

function sendError(ws, code) {
  send(ws, { type: 'error', code });
}

// Name shown to other players: the nickname or "Corsair 42"
function displayName(player) {
  return player.nick || autoNick(player.id);
}

function roomOf(player) {
  return player.roomId ? rooms.get(player.roomId) : undefined;
}

function opponentOf(room, playerId) {
  const id = room.playerIds.find((pid) => pid !== playerId);
  return id ? players.get(id) : undefined;
}

function isInActiveGame(player) {
  const room = roomOf(player);
  return Boolean(room && ACTIVE_STATUSES.includes(room.status));
}

module.exports = {
  players,
  rooms,
  ACTIVE_STATUSES,
  sendTo,
  sendError,
  displayName,
  roomOf,
  opponentOf,
  isInActiveGame,
};
