// Usage numbers for people: a regular line in the hosting logs and a summary
// in Telegram once a day and when the server stops.

const config = require('./config');
const alerts = require('./alerts');
const { counters, getStats } = require('./stats');

const startedAt = Date.now();
const uptimeMin = () => Math.round((Date.now() - startedAt) / 60_000);

// A short usage summary for the shutdown and daily messages. Online only (the
// server never sees games against the computer). "uptime" says what period the
// numbers cover, since the counters reset whenever the instance restarts.
function sessionSummary(title) {
  const s = getStats();
  const e = alerts.errorCounts();
  const details = alerts.errorDetails();
  return [
    title,
    `peak online: ${s.peakOnline}`,
    `peak games at once: ${s.peakConcurrentGames}`,
    `players: ${s.totalPlayers}`,
    `games: ${s.gamesPlayed}`,
    `finished: ${s.gamesFinished}`,
    `fled: ${s.gamesFled}`,
    `surrendered: ${s.gamesSurrendered}`,
    `left: ${s.gamesLeft}`,
    `avg game: ${s.avgGameSec}s`,
    `from queue: ${s.queueMatches}`,
    `from invite: ${s.inviteMatches}`,
    `nicks rejected: ${s.nicksRejected}`,
    `errors (server): ${e.server}`,
    `errors (client): ${e.client}`,
    `uptime: ${uptimeMin()}min`,
    ...(details ? ['', 'errors:', details] : []),
  ].join('\n');
}

// online: returns the number of open connections
function startReports(online) {
  // A regular stats line so you can watch load in the hosting logs: how many
  // players are online now, the peak since start, games finished, and so on.
  setInterval(() => {
    const s = getStats();
    console.log(
      `[stats] online=${online()} peak=${s.peakOnline} ` +
        `games=${s.gamesPlayed} playing=${s.gamesInProgress} rooms=${s.rooms} ` +
        `queue=${s.inQueue} connections=${s.connections} uptime=${uptimeMin()}min`,
    );
  }, config.STATS_INTERVAL_MS).unref();

  // Once a day, while the instance is awake and there was some activity, send the
  // summary to Telegram so the channel slowly builds a usage history.
  setInterval(() => {
    if (counters.connections > 0) alerts.sendInfo(sessionSummary('📊 daily summary'));
  }, config.DAILY_SUMMARY_INTERVAL_MS).unref();
}

module.exports = { sessionSummary, startReports };
