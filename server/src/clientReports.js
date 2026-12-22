// POST /report: the browser sends client-side errors here; they are logged and
// counted like server errors. The address is public, so every sender gets only
// a few reports: one person cannot fill the log or cause a false error spike.

const config = require('./config');
const { isOriginAllowed, clientIp } = require('./access');
const alerts = require('./alerts');

const MAX_BODY_BYTES = 10_000;

// Reports per IP address in the current window
let windowStart = 0;
const reportsByIp = new Map();

function isOverLimit(ip) {
  const now = Date.now();
  if (now - windowStart >= config.ERROR_BURST_WINDOW_MS) {
    windowStart = now;
    reportsByIp.clear();
  }
  const count = (reportsByIp.get(ip) || 0) + 1;
  reportsByIp.set(ip, count);
  return count > config.MAX_REPORTS_PER_IP;
}

function answer(res, status) {
  res.writeHead(status);
  res.end();
}

function handleReport(req, res) {
  if (!isOriginAllowed(req.headers.origin)) {
    answer(res, 403);
    return;
  }
  if (isOverLimit(clientIp(req))) {
    answer(res, 429);
    return;
  }

  // The body comes as text, which avoids a CORS preflight
  let body = '';
  req.on('data', (chunk) => {
    body += chunk;
    if (body.length > MAX_BODY_BYTES) req.destroy();
  });
  req.on('end', () => {
    try {
      alerts.reportClientError(JSON.parse(body));
    } catch {
      // ignore malformed reports
    }
    answer(res, 204);
  });
}

module.exports = { handleReport };
