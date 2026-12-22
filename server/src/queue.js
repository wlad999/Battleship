// Players waiting for a random opponent.

const { players, sendTo, displayName } = require('./state');

// Ids of players waiting for a random opponent.
const queue = [];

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

module.exports = {
  queue,
  queueStatusFor,
  broadcastQueueStatus,
  removeFromQueue,
};
