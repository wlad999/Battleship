// The way in for every client message: says hello to players and passes each
// message to the module that handles it.

const alerts = require('./alerts');
const { autoNick, checkNick, checkNickLocal } = require('./nick');
const { players, sendTo, sendError, roomOf, opponentOf } = require('./state');
const { queue, queueStatusFor, broadcastQueueStatus, removeFromQueue } = require('./queue');
const { roomStateFor } = require('./rooms');
const { ready, fire, surrender, rematch } = require('./battle');
const {
  joinQueue,
  leaveQueue,
  sendConfirmState,
  acceptMatch,
  declineMatch,
  createFriendRoom,
  joinFriendRoom,
  leave,
  waitForReturn,
} = require('./matchmaking');
const { chat } = require('./chat');
const { counters, everSeenPlayers } = require('./stats');

const PLAYER_ID_PATTERN = /^[\w-]{8,64}$/;

// ---------- player ----------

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
    counters.nicksRejected += 1;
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

function sendWelcome(player) {
  sendTo(player, {
    type: 'welcome',
    nick: player.nick,
    autoNick: autoNick(player.id),
    roomId: player.roomId,
  });
}

// A new nickname from the online panel. On rejection the old one stays.
async function setNick(player, { nick }) {
  const checked = await checkNick(nick);
  if (!checked.ok) {
    counters.nicksRejected += 1;
    sendTo(player, { type: 'nickRejected', reason: checked.reason });
    return;
  }
  player.nick = checked.nick;
  sendWelcome(player);
  if (queue.includes(player.id)) broadcastQueueStatus();
}

// The client tells whether a battle vs CPU is going on
function setBusy(player, { busy }) {
  player.busy = Boolean(busy);
}

// Connection check from the client (it reconnects when no answer comes)
function ping(player) {
  sendTo(player, { type: 'pong' });
}

// ---------- messages ----------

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
  surrender,
  chat,
  rematch,
};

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
    // Only own keys: "toString" and the like are not message types
    const handler = Object.hasOwn(handlers, message.type) && handlers[message.type];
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

module.exports = { handleMessage, handleDisconnect };
