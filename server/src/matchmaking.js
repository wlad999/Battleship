// How players get into a game and out of it: the random queue, the question
// to a busy player, invite links, leaving and coming back.

const config = require('./config');
const {
  players,
  rooms,
  ACTIVE_STATUSES,
  sendTo,
  displayName,
  roomOf,
  opponentOf,
  isInActiveGame,
} = require('./state');
const { queue, broadcastQueueStatus, removeFromQueue } = require('./queue');
const { createRoom, closeRoom, clearRoomTimer, setRoomTimer, roomStateFor } = require('./rooms');
const { announceMatch, finishGame } = require('./battle');
const { counters } = require('./stats');

const ROOM_ID_PATTERN = /^[\w-]{4,32}$/;

// ---------- random opponent ----------

// Came to a busy player and waits for their answer
function isWaitingForAnswer(player) {
  const room = roomOf(player);
  return room?.status === 'confirming' && room.playerIds[1] === player.id;
}

function joinQueue(player) {
  // Asking again must not restart the busy player's time to answer
  if (queue.includes(player.id) || isWaitingForAnswer(player)) return;
  if (!prepareForNewGame(player)) return;

  const opponentId = queue.find((id) => players.get(id)?.ws);
  if (opponentId) {
    queue.splice(queue.indexOf(opponentId), 1);
    broadcastQueueStatus();
    const waiting = players.get(opponentId);
    const room = createRoom([opponentId, player.id], 'placing', 'queue');
    if (waiting.busy) askToConfirm(room, waiting, player);
    else announceMatch(room);
    return;
  }

  queue.push(player.id);
  broadcastQueueStatus();
}

// Stop searching, also while the other player decides
function leaveQueue(player) {
  if (isWaitingForAnswer(player)) {
    leaveRoom(player, 'left');
    sendTo(player, { type: 'matchCancelled' });
  }
  removeFromQueue(player);
}

// The waiting player is busy with the CPU: they get some seconds to accept,
// the one who came waits without placing ships.
function askToConfirm(room, waiting, joiner) {
  room.status = 'confirming';
  setRoomTimer(room, 'confirm', config.CONFIRM_TIMEOUT_MS, () => declineMatch(waiting));
  sendConfirmState(room, waiting);
  sendConfirmState(room, joiner);
  console.log(`[room ${room.id}] match: waiting for confirmation`);
}

// The question for the busy player, "wait" for the other one
// (sent again after a reconnect)
function sendConfirmState(room, player) {
  const opponentNick = displayName(opponentOf(room, player.id));
  if (room.playerIds[0] === player.id) {
    const timeoutMs = Math.max(0, room.timer.deadline - Date.now());
    sendTo(player, { type: 'matchOffer', opponentNick, timeoutMs });
  } else {
    sendTo(player, { type: 'waitingForConfirm', opponentNick });
  }
}

function acceptMatch(player) {
  const room = roomOf(player);
  if (!room || room.status !== 'confirming' || room.playerIds[0] !== player.id) return;
  player.busy = false;
  announceMatch(room);
}

// Declined or no answer in time: the busy player stays out of the queue,
// the other one goes back to searching.
function declineMatch(player) {
  const room = roomOf(player);
  if (!room || room.status !== 'confirming' || room.playerIds[0] !== player.id) return;
  const joiner = opponentOf(room, player.id);
  clearRoomTimer(room);
  rooms.delete(room.id);
  player.roomId = null;
  sendTo(player, { type: 'matchCancelled' });
  if (joiner) {
    joiner.roomId = null;
    sendTo(joiner, { type: 'matchDeclined', opponentNick: displayName(player) });
    if (joiner.ws) joinQueue(joiner);
  }
  console.log(`[room ${room.id}] match declined`);
}

// ---------- invite link ----------

function createFriendRoom(player) {
  if (!prepareForNewGame(player)) return;
  const room = createRoom([player.id], 'waiting', 'invite');
  sendTo(player, { type: 'roomCreated', roomId: room.id });
  console.log(`[room ${room.id}] created by link`);
}

function joinFriendRoom(player, { roomId }) {
  const room = typeof roomId === 'string' && ROOM_ID_PATTERN.test(roomId) && rooms.get(roomId);
  if (!room) {
    sendTo(player, { type: 'error', code: 'roomNotFound' });
    return;
  }
  if (room.playerIds.includes(player.id)) {
    sendTo(player, roomStateFor(room, player));
    return;
  }
  if (room.playerIds.length >= 2) {
    sendTo(player, { type: 'error', code: 'roomFull' });
    return;
  }
  if (!prepareForNewGame(player)) return;

  room.playerIds.push(player.id);
  player.roomId = room.id;
  room.status = 'placing';
  announceMatch(room);

  // The friend who sent the link is away: from now on the usual time to return
  const host = opponentOf(room, player.id);
  if (!host.ws) waitForReturn(host, room);
}

// ---------- leaving and coming back ----------

// Before joining a new game: leave the queue and any finished or empty room.
// Returns false if the player is in the middle of a game.
function prepareForNewGame(player) {
  if (isInActiveGame(player)) {
    sendTo(player, { type: 'error', code: 'alreadyInGame' });
    return false;
  }
  removeFromQueue(player);
  leaveRoom(player, 'left');
  return true;
}

function leave(player) {
  removeFromQueue(player);
  leaveRoom(player, 'left');
}

// Takes the player out of their room. If a battle was going on, leaving
// counts as fleeing: the opponent wins.
function leaveRoom(player, reason) {
  const room = roomOf(player);
  player.roomId = null;
  if (!room) return;

  const opponent = opponentOf(room, player.id);
  if (room.status === 'confirming') {
    // The match never started: the other player simply keeps searching
    clearRoomTimer(room);
    rooms.delete(room.id);
    if (opponent) {
      opponent.roomId = null;
      sendTo(opponent, { type: 'matchCancelled' });
      if (opponent.ws) joinQueue(opponent);
    }
    return;
  }
  if (opponent && room.status === 'playing') {
    counters.gamesLeft += 1;
    finishGame(room, opponent.id, 'fled');
  }
  closeRoom(room, opponent, reason);
}

// Give a disconnected player time to come back (reload, phone in the pocket).
function waitForReturn(player, room) {
  if (room && ACTIVE_STATUSES.includes(room.status)) {
    sendTo(opponentOf(room, player.id), {
      type: 'opponentDisconnected',
      timeoutMs: config.RECONNECT_TIMEOUT_MS,
    });
  }

  clearTimeout(player.leaveTimer);
  player.leaveTimer = setTimeout(
    () => {
      leaveRoom(player, 'timeout');
      players.delete(player.id);
    },
    room?.status === 'waiting' ? config.INVITE_TIMEOUT_MS : config.RECONNECT_TIMEOUT_MS,
  );
}

module.exports = {
  joinQueue,
  leaveQueue,
  sendConfirmState,
  acceptMatch,
  declineMatch,
  createFriendRoom,
  joinFriendRoom,
  leave,
  waitForReturn,
};
