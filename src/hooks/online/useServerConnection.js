import { useCallback, useEffect, useRef, useState } from 'react';

import {
  PING_INTERVAL_MS,
  PONG_TIMEOUT_MS,
  RECONNECT_MAX_MS,
  RECONNECT_MIN_MS,
  getServerUrl,
} from '@/online/config';
import { getNick, getPlayerId } from '@/online/storage';

// Page just opened: no "offline" until the first connection had this long.
// The free hosting puts an idle server to sleep; waking up takes up to a minute.
const FIRST_CONNECT_GRACE_MS = 60_000;

// Server close code: this player connected again from another tab
const CLOSE_OPENED_ELSEWHERE = 4000;

// One WebSocket connection to the multiplayer server: connect, say hello,
// check the connection with ping/pong, reconnect when it drops.
// Knows nothing about the game: messages go to onMessage(msg), a closed
// connection to onClose({ openedElsewhere }).
export function useServerConnection({ onMessage, onClose }) {
  const [connected, setConnected] = useState(false);
  // Sure there is no connection: it was lost, the device has no network, or
  // the first one did not come within FIRST_CONNECT_GRACE_MS (the "online"
  // button turns red "offline")
  const [offline, setOffline] = useState(false);
  const [available, setAvailable] = useState(false);

  const wsRef = useRef(null);
  // Latest callbacks for the socket handlers
  const onMessageRef = useRef(onMessage);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onMessageRef.current = onMessage;
    onCloseRef.current = onClose;
  });

  // Returns false when there is no connection (the message is not sent)
  const send = useCallback((message) => {
    const ws = wsRef.current;
    if (ws?.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify(message));
    return true;
  }, []);

  useEffect(() => {
    const url = getServerUrl();
    if (!url) return;
    setAvailable(true);

    let disposed = false;
    let retryTimer = null;
    let retryDelay = RECONNECT_MIN_MS;
    let pingTimer = null;
    let pongTimer = null;
    let graceTimer = null;
    // Asks the server for an answer; set for every open connection
    let checkConnection = null;
    // Before the first connection a failed try is not "offline" yet (the
    // grace timer decides), unless the device itself has no network; after
    // it, a lost connection is
    let everConnected = false;

    const stopPing = () => {
      clearInterval(pingTimer);
      clearTimeout(pongTimer);
      checkConnection = null;
    };

    const connect = () => {
      if (disposed) return;
      const ws = new WebSocket(url);
      wsRef.current = ws;

      // A dead connection may never fire onclose by itself (no network):
      // drop it and handle it as closed right away
      const dropDeadConnection = () => {
        ws.onclose = null;
        ws.close();
        handleClose({ code: 0 });
      };

      ws.onopen = () => {
        retryDelay = RECONNECT_MIN_MS;
        clearTimeout(graceTimer);
        everConnected = true;
        setConnected(true);
        setOffline(false);
        stopPing();
        checkConnection = () => {
          ws.send(JSON.stringify({ type: 'ping' }));
          clearTimeout(pongTimer);
          pongTimer = setTimeout(dropDeadConnection, PONG_TIMEOUT_MS);
        };
        pingTimer = setInterval(checkConnection, PING_INTERVAL_MS);
        ws.send(
          JSON.stringify({
            type: 'hello',
            playerId: getPlayerId(),
            nick: getNick(),
          }),
        );
      };

      ws.onmessage = (event) => {
        let msg;
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }
        if (msg.type === 'pong') {
          clearTimeout(pongTimer);
          return;
        }
        onMessageRef.current(msg);
      };

      const handleClose = (event) => {
        stopPing();
        if (wsRef.current === ws) wsRef.current = null;
        setConnected(false);
        if (everConnected || !navigator.onLine) setOffline(true);
        if (disposed) return;
        const openedElsewhere = event.code === CLOSE_OPENED_ELSEWHERE;
        onCloseRef.current({ openedElsewhere });
        // The same player opened the game in another tab: that tab plays now.
        // No auto-reconnect here, or the two tabs would keep kicking each
        // other out. Coming back to this tab reconnects it (reconnectNow).
        if (openedElsewhere) return;
        clearTimeout(retryTimer);
        retryTimer = setTimeout(connect, retryDelay);
        retryDelay = Math.min(retryDelay * 2, RECONNECT_MAX_MS);
      };
      ws.onclose = handleClose;
    };

    // Phone back from the background, or the network is back: reconnect
    // right away, or check a connection that may have died meanwhile
    const reconnectNow = () => {
      if (document.visibilityState !== 'visible') return;
      if (wsRef.current) {
        checkConnection?.();
        return;
      }
      clearTimeout(retryTimer);
      retryDelay = RECONNECT_MIN_MS;
      connect();
    };

    graceTimer = setTimeout(() => setOffline(true), FIRST_CONNECT_GRACE_MS);
    connect();
    document.addEventListener('visibilitychange', reconnectNow);
    window.addEventListener('online', reconnectNow);
    return () => {
      disposed = true;
      clearTimeout(retryTimer);
      clearTimeout(graceTimer);
      stopPing();
      document.removeEventListener('visibilitychange', reconnectNow);
      window.removeEventListener('online', reconnectNow);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, []);

  return { send, connected, offline, available };
}
