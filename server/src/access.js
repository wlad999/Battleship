// Who is asking: the site the request came from and the real IP address.

const config = require('./config');

// Comma-separated list of sites allowed to connect, e.g.
// "https://battleship-2kb1.vercel.app,http://localhost:3000". Empty = allow all.
const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

function isOriginAllowed(origin) {
  return !allowedOrigins.length || allowedOrigins.includes(origin);
}

function clientIp(req) {
  const fromProxy = req.headers[config.CLIENT_IP_HEADER];
  return (typeof fromProxy === 'string' && fromProxy.trim()) || req.socket.remoteAddress;
}

module.exports = { allowedOrigins, isOriginAllowed, clientIp };
