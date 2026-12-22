// Plain HTTP requests: the health check, error reports from the browser and
// messages from Telegram.

const config = require('./config');
const alerts = require('./alerts');
const { handleReport } = require('./clientReports');
const contactBot = require('./contactBot');
const telegram = require('./telegram');

// Telegram sends messages for the contact bot here
async function handleTelegramRequest(req, res) {
  const isFromTelegram =
    config.TELEGRAM_BOT_TOKEN &&
    req.headers['x-telegram-bot-api-secret-token'] === telegram.webhookSecret();
  if (!isFromTelegram) {
    res.writeHead(403);
    res.end();
    return;
  }
  try {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    // Answer first: Telegram repeats the request if it waits too long
    res.writeHead(200);
    res.end();
    await contactBot.handleUpdate(JSON.parse(Buffer.concat(chunks).toString('utf8')));
  } catch (err) {
    alerts.reportServerError(err, 'contact bot');
  }
}

function handleRequest(req, res) {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('ok');
    return;
  }
  if (req.url === '/report' && req.method === 'POST') {
    handleReport(req, res);
    return;
  }
  if (req.url === '/telegram' && req.method === 'POST') {
    handleTelegramRequest(req, res);
    return;
  }
  res.writeHead(404);
  res.end();
}

module.exports = { handleRequest };
