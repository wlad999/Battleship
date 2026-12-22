// Sends client-side errors to the game server (POST /report), which logs them
// and can alert a private Telegram channel. Off when no server is configured.
// Nothing personal is sent: only the error message, stack, path and browser.
import { getServerUrl } from '@/online/config';

function reportUrl() {
  const ws = getServerUrl();
  if (!ws) return null;
  // ws://host -> http://host, wss://host -> https://host
  return `${ws.replace(/^ws/, 'http')}/report`;
}

// Don't flood the server: at most one report every 10 seconds per page.
const MIN_INTERVAL_MS = 10_000;
let lastSent = 0;

export function reportClientError(error, where) {
  try {
    if (typeof window === 'undefined') return;
    const url = reportUrl();
    if (!url) return;

    const now = Date.now();
    if (now - lastSent < MIN_INTERVAL_MS) return;
    lastSent = now;

    const body = JSON.stringify({
      message: String((error && error.message) || error || 'error').slice(
        0,
        300,
      ),
      stack: String((error && error.stack) || '').slice(0, 1500),
      where: where || '',
      path: window.location ? window.location.pathname : '',
      userAgent: navigator.userAgent ? navigator.userAgent.slice(0, 200) : '',
    });
    // text/plain avoids a CORS preflight; keepalive lets it send during a crash.
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Reporting must never throw and break the app.
  }
}

let installed = false;

// Global handlers for errors React does not catch (event handlers, async code).
export function initErrorReporting() {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  window.addEventListener('error', (event) => {
    reportClientError(event.error || event.message, 'window.onerror');
  });
  window.addEventListener('unhandledrejection', (event) => {
    reportClientError(event.reason, 'unhandledrejection');
  });
}
