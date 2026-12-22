// Players, the random-opponent queue and game rooms.
// All game state lives here in memory; a server restart ends every game.

const crypto = require('crypto');
const config = require('./config');
const alerts = require('./alerts');
const { autoNick, checkChatText, checkNick, checkNickLocal } = require('./nick');
const {
  isValidFleet,
  createBoard,
  shoot,
  isFleetDestroyed,
  fleetOf,
  randomFleet,
} = require('./board');

// player: { id, nick, ws, roomId, lastChatAt, leaveTimer, busy }
// busy: fighting the CPU; a match from the queue must be accepted
const players = new Map();
// room: { id, playerIds, status, boards, turn, winner, shots, rematch, timer, score }
// timer: { kind: 'confirm' | 'placing' | 'turn' | 'lastChance' | 'idle', deadline, handle } or null
// status: 'waiting' (link created, nobody joined) or 'confirming' (queue match,
// the waiting player must accept) -> 'placing' -> 'playing' -> 'over'
const rooms = new Map();
// Ids of players waiting for a random opponent.
const queue = [];
// Usage counters since the server started (for the stats summary and logs).
// All reset on restart; Render free also resets them when the instance sleeps.
let gamesPlayed = 0; // games that reached an end through finishGame
let gamesFinished = 0; // ended because all ships were sunk
let gamesFled = 0; // ended because a player ran out of turn time
let gamesLeft = 0; // ended because a player left mid-battle
let peakConcurrentGames = 0;
let totalGameMs = 0; // summed length of games that started a battle
let gamesTimed = 0; // how many games contributed to totalGameMs
let queueMatches = 0; // battles that started from the random queue
let inviteMatches = 0; // battles that started from an invite link
let nicksRejected = 0; // nicknames turned down by the filter
const everSeenPlayers = new Set(); // distinct player ids seen this session

const PLAYER_ID_PATTERN = /^[\w-]{8,64}$/;
const ROOM_ID_PATTERN = /^[\w-]{4,32}$/;
const ACTIVE_STATUSES = ['placing', 'playing'];

// ---------- helpers ----------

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

function sendWelcome(player) {
  sendTo(player, {
    type: 'welcome',
    nick: player.nick,
    autoNick: autoNick(player.id),
    roomId: player.roomId,
  });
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

// ---------- queue ----------

function queueStatusFor(player) {
  const waiting = queue
    .map((id) => players.get(id))
    .find((p) => p && p.id !== player.id);
  return {
    type: 'queueStatus',
    waitingNick: waiting ? displayName(waiting) : null,
    inQueue: queue.includes(player.id),
  };
}

function broadcastQueueStatus() {
  for (const player of players.values()) sendTo(player, queueStatusFor(player));
}

function removeFromQueue(player) {
  const index = queue.indexOf(player.id);
  if (index === -1) return;
  queue.splice(index, 1);
  broadcastQueueStatus();
}

// ---------- rooms ----------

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

// ---------- timers ----------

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

// Ship placement: clients start the battle themselves when their own
// countdown ends; the server waits a bit longer, then places the ships of
// anyone who sent nothing (closed page) and starts the battle.
function startPlacing(room) {
  room.status = 'placing';
  setRoomTimer(
    room,
    'placing',
    config.PLACEMENT_TIMEOUT_MS + config.PLACEMENT_GRACE_MS,
    () => {
      for (const pid of room.playerIds) {
        if (!room.boards[pid]) room.boards[pid] = createBoard(randomFleet());
      }
      startBattle(room);
    },
  );
}

function startBattle(room) {
  room.status = 'playing';
  room.startedAt = Date.now();
  if (room.origin === 'invite') inviteMatches += 1;
  else queueMatches += 1;
  const playing = [...rooms.values()].filter((r) => r.status === 'playing').length;
  if (playing > peakConcurrentGames) peakConcurrentGames = playing;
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

function sendTurnTimer(room) {
  for (const pid of room.playerIds) {
    sendTo(players.get(pid), { type: 'turnTimer', ...timerFor(room, pid) });
  }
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

// The player whose turn it is never shot: they lose and leave the room.
function fleeBattle(room) {
  const deserter = players.get(room.turn);
  const winner = opponentOf(room, room.turn);
  gamesFled += 1;
  finishGame(room, winner.id, 'fled');
  closeRoom(room, winner, 'fled');
  if (deserter) deserter.roomId = null;
}

function announceMatch(room) {
  startPlacing(room);
  for (const pid of room.playerIds) {
    const opponent = opponentOf(room, pid);
    sendTo(players.get(pid), {
      type: 'matchFound',
      roomId: room.id,
      opponentNick: displayName(opponent),
      placingTimeoutMs: config.PLACEMENT_TIMEOUT_MS,
    });
  }
  console.log(`[room ${room.id}] match: placing ships`);
}

function finishGame(room, winnerId, reason) {
  clearRoomTimer(room);
  room.status = 'over';
  room.winner = winnerId;
  room.turn = null;
  room.score[winnerId] = (room.score[winnerId] || 0) + 1;
  gamesPlayed += 1;
  if (room.startedAt) {
    totalGameMs += Date.now() - room.startedAt;
    gamesTimed += 1;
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
    gamesLeft += 1;
    finishGame(room, opponent.id, 'fled');
  }
  closeRoom(room, opponent, reason);
}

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
    timer: timerFor(room, player.id),
    score: scoreFor(room, player.id),
    opponentShips: iLost && opponentBoard ? fleetOf(opponentBoard) : null,
  };
}

// ---------- message handlers ----------

function hello(ws, { playerId, nick }) {
  if (typeof playerId !== 'string' || !PLAYER_ID_PATTERN.test(playerId)) {
    sendError(ws, 'badPlayerId');
    return;
  }
  // One connection is one player: a second hello may only repeat the same id
  if (ws.playerId && ws.playerId !== playerId) {
    sendError(ws, 'badPlayerId');
    return;
  }

  let player = players.get(playerId);
  if (player) {
    // Same player again (page reload, phone woke up, second tab).
    clearTimeout(player.leaveTimer);
    player.leaveTimer = null;
    if (player.ws && player.ws !== ws) player.ws.close(4000, 'opened elsewhere');
    player.ws = ws;
  } else {
    player = {
      id: playerId,
      nick: '',
      ws,
      roomId: null,
      lastChatAt: 0,
      leaveTimer: null,
      busy: false,
    };
    players.set(playerId, player);
  }
  // The nickname saved in the browser: local checks only, so the reply
  // comes at once. A bad one is dropped (the player gets the automatic name).
  const checked = checkNickLocal(nick);
  player.nick = checked.ok ? checked.nick : '';
  ws.playerId = playerId;
  everSeenPlayers.add(playerId);

  sendWelcome(player);
  if (!checked.ok) {
    nicksRejected += 1;
    sendTo(player, { type: 'nickRejected', reason: checked.reason });
  }
  sendTo(player, queueStatusFor(player));

  const room = roomOf(player);
  if (room?.status === 'confirming') {
    sendConfirmState(room, player);
  } else if (room) {
    sendTo(player, roomStateFor(room, player));
    sendTo(opponentOf(room, player.id), { type: 'opponentReconnected' });
  }
}

// A new nickname from the online panel. On rejection the old one stays.
async function setNick(player, { nick }) {
  const checked = await checkNick(nick);
  if (!checked.ok) {
    nicksRejected += 1;
    sendTo(player, { type: 'nickRejected', reason: checked.reason });
    return;
  }
  player.nick = checked.nick;
  sendWelcome(player);
  if (queue.includes(player.id)) broadcastQueueStatus();
}

function joinQueue(player) {
  if (queue.includes(player.id) || !prepareForNewGame(player)) return;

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

function leaveQueue(player) {
  removeFromQueue(player);
}

// The client tells whether a battle vs CPU is going on
function setBusy(player, { busy }) {
  player.busy = Boolean(busy);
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

function leave(player) {
  removeFromQueue(player);
  leaveRoom(player, 'left');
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
    gamesFinished += 1;
    finishGame(room, player.id, 'allSunk');
  }
  else startTurnTimer(room);
}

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
    shots: [],
    rematch: new Set(),
  });
  startPlacing(room);
  for (const pid of room.playerIds) {
    sendTo(players.get(pid), {
      type: 'rematchStart',
      placingTimeoutMs: config.PLACEMENT_TIMEOUT_MS,
    });
  }
  console.log(`[room ${room.id}] rematch`);
}

// Connection check from the client (it reconnects when no answer comes)
function ping(player) {
  sendTo(player, { type: 'pong' });
}

const handlers = {
  ping,
  setNick,
  joinQueue,
  leaveQueue,
  setBusy,
  acceptMatch,
  declineMatch,
  createRoom: createFriendRoom,
  joinRoom: joinFriendRoom,
  leave,
  ready,
  shoot: fire,
  chat,
  rematch,
};

// ---------- entry points used by index.js ----------

function handleMessage(ws, raw) {
  let message;
  try {
    message = JSON.parse(raw);
  } catch {
    sendError(ws, 'badMessage');
    return;
  }
  if (!message || typeof message.type !== 'string') {
    sendError(ws, 'badMessage');
    return;
  }

  try {
    if (message.type === 'hello') {
      hello(ws, message);
      return;
    }
    const player = ws.playerId && players.get(ws.playerId);
    if (!player || player.ws !== ws) {
      sendError(ws, 'helloFirst');
      return;
    }
    const handler = handlers[message.type];
    if (!handler) {
      sendError(ws, 'unknownType');
      return;
    }
    // Some handlers are async (setNick waits for the nickname check)
    Promise.resolve(handler(player, message)).catch((err) => {
      console.error(`[lobby] failed to handle "${message.type}"`, err);
      alerts.reportServerError(err, `handling "${message.type}"`);
      sendError(ws, 'serverError');
    });
  } catch (err) {
    console.error(`[lobby] failed to handle "${message.type}"`, err);
    alerts.reportServerError(err, `handling "${message.type}"`);
    sendError(ws, 'serverError');
  }
}

function handleDisconnect(ws) {
  const player = ws.playerId && players.get(ws.playerId);
  // A newer connection of the same player may have replaced this one.
  if (!player || player.ws !== ws) return;

  player.ws = null;
  removeFromQueue(player);

  waitForReturn(player, roomOf(player));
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

function getStats() {
  return {
    playersOnline: [...players.values()].filter((p) => p.ws).length,
    rooms: rooms.size,
    gamesInProgress: [...rooms.values()].filter((r) => r.status === 'playing').length,
    inQueue: queue.length,
    gamesPlayed,
    gamesFinished,
    gamesFled,
    gamesLeft,
    peakConcurrentGames,
    avgGameSec: gamesTimed ? Math.round(totalGameMs / gamesTimed / 1000) : 0,
    totalPlayers: everSeenPlayers.size,
    queueMatches,
    inviteMatches,
    nicksRejected,
  };
}

module.exports = { handleMessage, handleDisconnect, getStats };
