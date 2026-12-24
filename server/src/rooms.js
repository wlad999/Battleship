// Game rooms: creating and closing them, the room timer, and what a player
// is allowed to see of a room.

const crypto = require('crypto');
const config = require('./config');
const { fleetOf } = require('./board');
const { players, rooms, sendTo, displayName, opponentOf } = require('./state');

function createRoom(playerIds, status, origin) {
  let id;
  do {
    id = crypto.randomBytes(6).toString('base64url');
  } while (rooms.has(id));

  const room = {
    id,
    playerIds,
    status,
    // 'queue' (random opponent) or 'invite' (friend link); for stats
    origin: origin || null,
    boards: {},
    turn: null,
    winner: null,
    // why the last game ended, see finishGame
    endReason: null,
    shots: [],
    rematch: new Set(),
    timer: null,
    // wins per player id, kept across rematches in this room
    score: {},
  };
  rooms.set(id, room);
  for (const pid of playerIds) players.get(pid).roomId = id;
  return room;
}

// Closes the room; the player who stays is told the other one left.
function closeRoom(room, stayingPlayer, reason) {
  clearRoomTimer(room);
  if (stayingPlayer) {
    sendTo(stayingPlayer, { type: 'opponentLeft', reason });
    stayingPlayer.roomId = null;
  }
  rooms.delete(room.id);
  console.log(`[room ${room.id}] closed (${reason})`);
}

// ---------- timer ----------

function clearRoomTimer(room) {
  if (room.timer) clearTimeout(room.timer.handle);
  room.timer = null;
}

function setRoomTimer(room, kind, ms, onExpire) {
  clearRoomTimer(room);
  room.timer = { kind, deadline: Date.now() + ms, handle: setTimeout(onExpire, ms) };
}

function timerFor(room, playerId) {
  if (!room.timer || room.timer.kind === 'idle') return null;
  // For placing, clients see the time without the server's extra wait
  const grace = room.timer.kind === 'placing' ? config.PLACEMENT_GRACE_MS : 0;
  return {
    kind: room.timer.kind,
    remainingMs: Math.max(0, room.timer.deadline - Date.now() - grace),
    yourTurn: room.turn === playerId,
  };
}

// ---------- what a player sees ----------

function shotForPlayer(shot, playerId) {
  return {
    by: shot.by === playerId ? 'you' : 'opponent',
    idx: shot.idx,
    result: shot.result,
    shipId: shot.shipId ?? null,
    shipCells: shot.shipCells ?? null,
  };
}

// Wins in this room: { you, opponent }
function scoreFor(room, playerId) {
  const opponentId = room.playerIds.find((pid) => pid !== playerId);
  return { you: room.score[playerId] || 0, opponent: room.score[opponentId] || 0 };
}

// Full picture of the room for one player, used after a reconnect.
function roomStateFor(room, player) {
  const opponent = opponentOf(room, player.id);
  const myBoard = room.boards[player.id];
  const opponentBoard = opponent && room.boards[opponent.id];
  const iLost = room.status === 'over' && room.winner !== player.id;

  return {
    type: 'roomState',
    roomId: room.id,
    status: room.status,
    opponentNick: opponent ? displayName(opponent) : null,
    opponentConnected: Boolean(opponent && opponent.ws),
    youAreReady: Boolean(myBoard),
    opponentReady: Boolean(opponentBoard),
    yourShips: myBoard ? fleetOf(myBoard) : null,
    yourTurn: room.turn === player.id,
    shots: room.shots.map((shot) => shotForPlayer(shot, player.id)),
    youWon: room.status === 'over' ? room.winner === player.id : null,
    endReason: room.endReason,
    timer: timerFor(room, player.id),
    score: scoreFor(room, player.id),
    // who has already asked for a rematch
    rematchAsked: room.rematch.has(player.id),
    rematchOffered: Boolean(opponent && room.rematch.has(opponent.id)),
    opponentShips: iLost && opponentBoard ? fleetOf(opponentBoard) : null,
  };
}

module.exports = {
  createRoom,
  closeRoom,
  clearRoomTimer,
  setRoomTimer,
  timerFor,
  shotForPlayer,
  scoreFor,
  roomStateFor,
};
