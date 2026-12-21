// Address of the multiplayer server.
// Production: set NEXT_PUBLIC_WS_URL (e.g. wss://<name>.onrender.com).
// Development: the local server (server/, port 8080) on the same host, so a
// phone on the same network can play too.
// null = online play is off (the buttons are hidden).
export function getServerUrl() {
  if (process.env.NEXT_PUBLIC_WS_URL) return process.env.NEXT_PUBLIC_WS_URL;
  if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined') {
    return `ws://${window.location.hostname}:8080`;
  }
  return null;
}

// How long to wait before reconnecting after the connection drops
export const RECONNECT_MIN_MS = 1000;
export const RECONNECT_MAX_MS = 10000;

// Connection check: a ping every PING_INTERVAL_MS; no answer within
// PONG_TIMEOUT_MS = the connection is dead (lost network), reconnect
export const PING_INTERVAL_MS = 10000;
export const PONG_TIMEOUT_MS = 5000;
