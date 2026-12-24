// One game in a room: placing ships, turns and shots, the end, the rematch.

const config = require('./config');
const {
  isValidFleet,
  createBoard,
  shoot,
  isFleetDestroyed,
  fleetOf,
  randomFleet,
} = require('./board');
const { players, rooms, sendTo, displayName, roomOf, opponentOf } = require('./state');
const {
  closeRoom,
  clearRoomTimer,
  setRoomTimer,
  timerFor,
  shotForPlayer,
  scoreFor,
} = require('./rooms');
const { counters } = require('./stats');

// ---------- placing ships ----------

function announceMatch(room) {
  startPlacing(room);
  for (const pid of room.playerIds) {
    const opponent = opponentOf(room, pid);
    sendTo(players.get(pid), {
      type: 'matchFound',
      roomId: room.id,
      opponentNick: displayName(opponent),
      opponentConnected: Boolean(opponent.ws),
      placingTimeoutMs: config.PLACEMENT_TIMEOUT_MS,
    });
  }
  console.log(`[room ${room.id}] match: placing ships`);
}

// Ship placement: clients start the battle themselves when their own
// countdown ends; the server waits a bit longer, then places the ships of
// anyone who sent nothing (closed page) and starts the battle.
function startPlacing(room) {
  room.status = 'placing';
  setRoomTimer(room, 'placing', config.PLACEMENT_TIMEOUT_MS + config.PLACEMENT_GRACE_MS, () => {
    for (const pid of room.playerIds) {
      if (!room.boards[pid]) room.boards[pid] = createBoard(randomFleet());
    }
    startBattle(room);
  });
}

function ready(player, { ships }) {
  const room = roomOf(player);
  if (!room || room.status !== 'placing' || room.boards[player.id]) {
    sendTo(player, { type: 'error', code: 'notPlacing' });
    return;
  }
  if (!isValidFleet(ships)) {
    sendTo(player, { type: 'error', code: 'invalidFleet' });
    return;
  }

  room.boards[player.id] = createBoard(ships);
  const opponent = opponentOf(room, player.id);
  sendTo(player, { type: 'readyAccepted' });
  sendTo(opponent, { type: 'opponentReady' });

  if (opponent && room.boards[opponent.id]) startBattle(room);
}

// ---------- turns and shots ----------

function startBattle(room) {
  room.status = 'playing';
  room.startedAt = Date.now();
  if (room.origin === 'invite') counters.inviteMatches += 1;
  else counters.queueMatches += 1;
  const playing = [...rooms.values()].filter((r) => r.status === 'playing').length;
  if (playing > counters.peakConcurrentGames) counters.peakConcurrentGames = playing;
  room.turn = room.playerIds[Math.floor(Math.random() * room.playerIds.length)];
  for (const pid of room.playerIds) {
    sendTo(players.get(pid), {
      type: 'gameStart',
      yourTurn: room.turn === pid,
      // The ships the server plays with (placed by the server if it was late)
      yourShips: fleetOf(room.boards[pid]),
    });
  }
  startTurnTimer(room);
  console.log(`[room ${room.id}] battle started`);
}

// Every shot restarts the turn time. When it runs out the shooter gets a
// last chance; when that runs out too, the shooter has fled the battle.
function startTurnTimer(room) {
  setRoomTimer(room, 'turn', config.TURN_TIMEOUT_MS, () => {
    setRoomTimer(room, 'lastChance', config.LAST_CHANCE_MS, () => fleeBattle(room));
    sendTurnTimer(room);
  });
  sendTurnTimer(room);
}

function sendTurnTimer(room) {
  for (const pid of room.playerIds) {
    sendTo(players.get(pid), { type: 'turnTimer', ...timerFor(room, pid) });
  }
}

function fire(player, { idx }) {
  const room = roomOf(player);
  if (!room || room.status !== 'playing') {
    sendTo(player, { type: 'error', code: 'notPlaying' });
    return;
  }
  if (room.turn !== player.id) {
    sendTo(player, { type: 'error', code: 'notYourTurn' });
    return;
  }

  const opponent = opponentOf(room, player.id);
  const outcome = shoot(room.boards[opponent.id], idx);
  if (!outcome) {
    sendTo(player, { type: 'error', code: 'badTarget' });
    return;
  }

  // A hit keeps the turn, a miss passes it (same rule as the game vs CPU).
  if (outcome.result === 'miss') room.turn = opponent.id;

  const shot = { by: player.id, idx, ...outcome };
  room.shots.push(shot);
  for (const pid of room.playerIds) {
    sendTo(players.get(pid), {
      type: 'shotResult',
      ...shotForPlayer(shot, pid),
      yourTurn: room.turn === pid,
    });
  }

  if (isFleetDestroyed(room.boards[opponent.id])) {
    counters.gamesFinished += 1;
    finishGame(room, player.id, 'allSunk');
  } else startTurnTimer(room);
}

// The player gives up, in anyone's turn. Unlike fleeing, the room stays open:
// both can play again.
function surrender(player) {
  const room = roomOf(player);
  if (!room || room.status !== 'playing') {
    sendTo(player, { type: 'error', code: 'notPlaying' });
    return;
  }
  counters.gamesSurrendered += 1;
  finishGame(room, opponentOf(room, player.id).id, 'surrendered');
}

// The player whose turn it is never shot: they lose and leave the room.
function fleeBattle(room) {
  const deserter = players.get(room.turn);
  const winner = opponentOf(room, room.turn);
  counters.gamesFled += 1;
  finishGame(room, winner.id, 'fled');
  closeRoom(room, winner, 'fled');
  if (deserter) deserter.roomId = null;
}

// ---------- the end ----------

function finishGame(room, winnerId, reason) {
  clearRoomTimer(room);
  room.status = 'over';
  room.winner = winnerId;
  room.endReason = reason;
  room.turn = null;
  room.score[winnerId] = (room.score[winnerId] || 0) + 1;
  counters.gamesPlayed += 1;
  if (room.startedAt) {
    counters.totalGameMs += Date.now() - room.startedAt;
    counters.gamesTimed += 1;
    room.startedAt = null;
  }

  for (const pid of room.playerIds) {
    const youWon = pid === winnerId;
    const winnerBoard = room.boards[winnerId];
    sendTo(players.get(pid), {
      type: 'gameOver',
      youWon,
      reason,
      score: scoreFor(room, pid),
      // Only the loser gets the winner's fleet, for the "Show all ships" button.
      opponentShips: !youWon && winnerBoard ? fleetOf(winnerBoard) : null,
    });
  }
  console.log(`[room ${room.id}] game over (${reason})`);
  // Nobody started a rematch for a while: close the room for both players
  setRoomTimer(room, 'idle', config.END_IDLE_TIMEOUT_MS, () => closeIdleRoom(room));
}

function closeIdleRoom(room) {
  clearRoomTimer(room);
  for (const pid of room.playerIds) {
    const player = players.get(pid);
    if (!player || player.roomId !== room.id) continue;
    sendTo(player, { type: 'opponentLeft', reason: 'idle' });
    player.roomId = null;
  }
  rooms.delete(room.id);
  console.log(`[room ${room.id}] closed (idle)`);
}

function rematch(player) {
  const room = roomOf(player);
  const opponent = room && opponentOf(room, player.id);
  if (!opponent || room.status !== 'over') return;

  room.rematch.add(player.id);
  if (room.rematch.size < 2) {
    sendTo(opponent, { type: 'rematchRequested' });
    return;
  }

  Object.assign(room, {
    boards: {},
    turn: null,
    winner: null,
    endReason: null,
    shots: [],
    rematch: new Set(),
  });
  startPlacing(room);
  for (const pid of room.playerIds) {
    sendTo(players.get(pid), {
      type: 'rematchStart',
      opponentConnected: Boolean(opponentOf(room, pid).ws),
      placingTimeoutMs: config.PLACEMENT_TIMEOUT_MS,
    });
  }
  console.log(`[room ${room.id}] rematch`);
}

module.exports = {
  announceMatch,
  ready,
  fire,
  surrender,
  finishGame,
  rematch,
};
