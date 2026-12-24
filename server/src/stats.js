// Usage counters since the server started (for the stats summary and logs).
// All reset on restart; Render free also resets them when the instance sleeps.

const { rooms } = require('./state');
const { queue } = require('./queue');

const counters = {
  connections: 0, // all connections, also the closed ones
  peakOnline: 0,
  gamesPlayed: 0, // games that reached an end through finishGame
  gamesFinished: 0, // ended because all ships were sunk
  gamesFled: 0, // ended because a player ran out of turn time
  gamesSurrendered: 0, // ended because a player gave up
  gamesLeft: 0, // ended because a player left mid-battle
  peakConcurrentGames: 0,
  totalGameMs: 0, // summed length of games that started a battle
  gamesTimed: 0, // how many games contributed to totalGameMs
  queueMatches: 0, // battles that started from the random queue
  inviteMatches: 0, // battles that started from an invite link
  nicksRejected: 0, // nicknames turned down by the filter
};
const everSeenPlayers = new Set(); // distinct player ids seen this session

function getStats() {
  return {
    connections: counters.connections,
    peakOnline: counters.peakOnline,
    rooms: rooms.size,
    gamesInProgress: [...rooms.values()].filter((r) => r.status === 'playing').length,
    inQueue: queue.length,
    gamesPlayed: counters.gamesPlayed,
    gamesFinished: counters.gamesFinished,
    gamesFled: counters.gamesFled,
    gamesSurrendered: counters.gamesSurrendered,
    gamesLeft: counters.gamesLeft,
    peakConcurrentGames: counters.peakConcurrentGames,
    avgGameSec: counters.gamesTimed
      ? Math.round(counters.totalGameMs / counters.gamesTimed / 1000)
      : 0,
    totalPlayers: everSeenPlayers.size,
    queueMatches: counters.queueMatches,
    inviteMatches: counters.inviteMatches,
    nicksRejected: counters.nicksRejected,
  };
}

module.exports = {
  counters,
  everSeenPlayers,
  getStats,
};
