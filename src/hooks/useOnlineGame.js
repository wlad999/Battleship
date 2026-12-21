import { useCallback, useEffect, useRef, useState } from 'react';

import { playSound, stopAllSound } from '@/audio/soundManager';
import { ENEMY, MODE_ONLINE, PLAYER } from '@/constants';
import { playIncomingShotSounds, playPlayerShotSounds } from '@/gameLogic';
import {
  PING_INTERVAL_MS,
  PONG_TIMEOUT_MS,
  RECONNECT_MAX_MS,
  RECONNECT_MIN_MS,
  getServerUrl,
} from '@/online/config';
import {
  applyShotToEnemy,
  applyShotToPlayer,
  createCpuSetup,
  createOnlineSetup,
  createPlayerBoard,
  createRandomBoard,
  getFleetToSend,
  restoreOnlineGame,
  revealEnemyFleet,
} from '@/online/onlineBoard';
import { getNick, getPlayerId, saveNick } from '@/online/storage';

// phase of the online game:
// off      - not in an online game (playing vs CPU)
// hosting  - link created, waiting for a friend to open it
// placing  - opponent found, placing ships
// ready    - my ships sent, waiting for the opponent
// playing  - battle
// over     - game finished (rematch possible while the opponent is here)
const initialOnline = {
  phase: 'off',
  roomId: null,
  inviteLink: null,
  opponentNick: null,
  opponentReady: false,
  opponentGone: false,
  // wins in this room { you, opponent }, shown on the end screen
  score: null,
  rematchAsked: false,
  rematchOffered: false,
  notice: null,
  // true: the notice hides by itself after NOTICE_HIDE_MS
  noticeTransient: false,
  // countdowns from the server, as ms timestamps
  placingDeadline: null,
  turnDeadline: null,
  lastChance: false,
  // why the last game ended: 'allSunk' | 'fled'
  endReason: null,
  // opponent found while a battle vs CPU is running: { opponentNick,
  // deadline } until the player switches or stays (the server decides)
  matchOffer: null,
  // we joined someone busy with the CPU: their nick while they decide
  waitingFor: null,
  // nick of the friend whose invite link we opened
  invitedBy: null,
  // the invite link was copied or shared: from now on we "wait for a friend"
  linkSent: false,
};

// Page just opened: no "offline" until the first connection had this long
const FIRST_CONNECT_GRACE_MS = 3000;

// Short info notices ("X is back.") hide after this time
const NOTICE_HIDE_MS = 5000;
// changes for a notice that hides by itself
const transientNotice = (text) => ({ notice: text, noticeTransient: true });

// Random-opponent queue, as the server reports it.
// waitingNick: nick of a player waiting in the queue ('' = no nick), or null
const initialQueue = { waitingNick: null, inQueue: false };

// Own name: nick chosen by the player ('' = none) and the automatic one
// from the server ("Corsair 42"); nickError when the server refused a nick
const initialProfile = { nick: '', autoNick: '', nickError: null };

const deadlineIn = (ms) => Date.now() + ms;

// Server close code: this player connected again from another tab
const CLOSE_OPENED_ELSEWHERE = 4000;

const ERROR_NOTICES = {
  roomNotFound: 'This game was not found. Ask your friend for a new link.',
  roomFull: 'This game is already full.',
  alreadyInGame: 'Finish or leave your current game first.',
  invalidFleet: 'The server did not accept the ship placement.',
};

function getInviteLink(roomId) {
  const { origin, pathname } = window.location;
  return `${origin}${pathname}?room=${roomId}`;
}

// Online game: one WebSocket connection to the multiplayer server.
// The server decides every shot; this hook turns its messages into
// gameState changes and sounds.
export function useOnlineGame({ gameState, setGameState }) {
  const [online, setOnline] = useState(initialOnline);
  const [connected, setConnected] = useState(false);
  // Sure there is no connection: it was lost, or the first one did not come
  // within FIRST_CONNECT_GRACE_MS (the "online" button turns red "offline")
  const [offline, setOffline] = useState(false);
  const [available, setAvailable] = useState(false);
  const [queue, setQueue] = useState(initialQueue);
  const [profile, setProfile] = useState(initialProfile);
  // Opponent found while this tab was in the background: the blinking tab
  // title ("⚓ Opponent found!"), or null
  const [attention, setAttention] = useState(null);
  // We opened a friend's invite link (the placing line says who invited us)
  const invitedRef = useRef(false);

  const wsRef = useRef(null);
  // Latest values for callbacks and socket handlers
  const stateRef = useRef(gameState);
  const onlineRef = useRef(online);
  // A shot is sent and its result has not come back yet (blocks double taps)
  const shotPendingRef = useRef(false);
  // Reason of the game that just ended (read before the next render)
  const endReasonRef = useRef(null);

  useEffect(() => {
    stateRef.current = gameState;
    onlineRef.current = online;
  });

  const send = useCallback((message) => {
    const ws = wsRef.current;
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message));
  }, []);

  // A notice set without noticeTransient stays until closed
  const updateOnline = useCallback((changes) => {
    const sticky =
      'notice' in changes && !('noticeTransient' in changes)
        ? { noticeTransient: false }
        : null;
    setOnline((prev) => ({ ...prev, ...changes, ...sticky }));
  }, []);

  const backToCpu = useCallback(
    (notice = null) => {
      const playerBoard = createRandomBoard();
      const enemyBoard = createRandomBoard();
      setGameState((prev) => createCpuSetup(prev, playerBoard, enemyBoard));
      setOnline({ ...initialOnline, notice });
    },
    [setGameState],
  );

  // Opponent found: horn sound (no file yet: plays nothing until a
  // 'horn' sound is added to soundAssets) and a blinking tab title
  // if the player looks at another tab
  const signalMatch = useCallback((title) => {
    playSound('horn');
    if (document.visibilityState !== 'visible' || !document.hasFocus()) {
      setAttention(title);
    }
  }, []);

  const startOnlineSetup = useCallback(() => {
    stopAllSound();
    playSound('ocean');
    shotPendingRef.current = false;
    const playerBoard = createRandomBoard();
    setGameState((prev) => createOnlineSetup(prev, playerBoard));
  }, [setGameState]);

  // ---------- server messages ----------

  const handleMessage = useCallback(
    (msg) => {
      const current = onlineRef.current;

      switch (msg.type) {
        case 'welcome': {
          saveNick(msg.nick);
          setProfile({
            nick: msg.nick,
            autoNick: msg.autoNick,
            nickError: null,
          });
          // The server lost our game (restart) or never had it
          if (!msg.roomId && current.phase === 'hosting') {
            setOnline({
              ...initialOnline,
              notice: 'The link expired. Create a new one.',
            });
          } else if (!msg.roomId && current.phase !== 'off') {
            backToCpu('Connection to the game was lost. Start a new one.');
          }
          const roomId = new URLSearchParams(window.location.search).get(
            'room',
          );
          if (roomId) {
            window.history.replaceState(null, '', window.location.pathname);
            if (roomId !== msg.roomId) {
              invitedRef.current = true;
              send({ type: 'joinRoom', roomId });
            }
          }
          break;
        }

        case 'roomCreated':
          updateOnline({
            ...initialOnline,
            phase: 'hosting',
            roomId: msg.roomId,
            inviteLink: getInviteLink(msg.roomId),
          });
          break;

        case 'nickRejected':
          setProfile((prev) => ({ ...prev, nickError: 'Choose another name' }));
          break;

        case 'queueStatus':
          setQueue({ waitingNick: msg.waitingNick, inQueue: msg.inQueue });
          break;

        case 'matchFound': {
          const opponentNick = msg.opponentNick || ENEMY;
          signalMatch(
            current.phase === 'hosting'
              ? `⚓ ${opponentNick} joined!`
              : '⚓ Opponent found!',
          );
          const invited = invitedRef.current;
          invitedRef.current = false;
          startOnlineSetup();
          setOnline({
            ...initialOnline,
            phase: 'placing',
            roomId: msg.roomId,
            opponentNick,
            invitedBy: invited ? opponentNick : null,
            placingDeadline: deadlineIn(msg.placingTimeoutMs),
          });
          break;
        }

        // We wait in the queue and fight the CPU: someone came, switch?
        case 'matchOffer':
          signalMatch('⚓ Opponent found!');
          setOnline({
            ...initialOnline,
            matchOffer: {
              opponentNick: msg.opponentNick || ENEMY,
              deadline: deadlineIn(msg.timeoutMs),
            },
          });
          break;

        // We came to someone busy with the CPU: they decide first
        case 'waitingForConfirm':
          updateOnline({ waitingFor: msg.opponentNick || ENEMY });
          break;

        // They said no (or did not answer): the server put us back in the queue
        case 'matchDeclined':
          updateOnline({
            waitingFor: null,
            ...transientNotice(
              `${msg.opponentNick || ENEMY} is busy. Searching for another opponent…`,
            ),
          });
          break;

        case 'matchCancelled':
          updateOnline({ matchOffer: null, waitingFor: null });
          break;

        case 'opponentReady':
          updateOnline({ opponentReady: true });
          break;

        case 'gameStart':
          // Own board = the ships the server plays with (it places them
          // itself if ours came too late)
          setGameState((prev) => ({
            ...prev,
            started: true,
            isPlayerTurn: msg.yourTurn,
            [PLAYER]: createPlayerBoard(msg.yourShips),
          }));
          updateOnline({ phase: 'playing', placingDeadline: null });
          break;

        case 'turnTimer':
          updateOnline({
            turnDeadline: deadlineIn(msg.remainingMs),
            lastChance: msg.kind === 'lastChance',
          });
          break;

        case 'shotResult':
          if (msg.by === 'you') {
            shotPendingRef.current = false;
            playPlayerShotSounds(msg.result);
            setGameState((prev) => ({
              ...prev,
              [ENEMY]: applyShotToEnemy(prev[ENEMY], msg),
              isPlayerTurn: msg.yourTurn,
            }));
          } else {
            playIncomingShotSounds(msg.result, msg.shipCells?.length);
            setGameState((prev) => ({
              ...prev,
              [PLAYER]: applyShotToPlayer(prev[PLAYER], msg.idx),
              isPlayerTurn: msg.yourTurn,
            }));
          }
          break;

        case 'gameOver':
          endReasonRef.current = msg.reason;
          // Win/loss sounds and animations follow `winner` (useGameAudio)
          setGameState((prev) => ({
            ...prev,
            winner: msg.youWon ? PLAYER : ENEMY,
            isPlayerTurn: false,
            [ENEMY]: msg.opponentShips
              ? revealEnemyFleet(prev[ENEMY], msg.opponentShips)
              : prev[ENEMY],
          }));
          updateOnline({
            phase: 'over',
            endReason: msg.reason,
            score: msg.score || null,
            turnDeadline: null,
            lastChance: false,
            // after fleeing the room is closed: no rematch
            opponentGone: msg.reason === 'fled',
          });
          break;

        case 'rematchRequested':
          updateOnline({ rematchOffered: true });
          break;

        case 'rematchStart':
          startOnlineSetup();
          endReasonRef.current = null;
          updateOnline({
            phase: 'placing',
            invitedBy: null,
            opponentReady: false,
            rematchAsked: false,
            rematchOffered: false,
            notice: null,
            endReason: null,
            placingDeadline: deadlineIn(msg.placingTimeoutMs),
          });
          break;

        case 'opponentDisconnected':
          updateOnline({
            notice: `${current.opponentNick} lost connection. Waiting for them to come back…`,
            noticeTransient: false,
          });
          break;

        case 'opponentReconnected':
          updateOnline(transientNotice(`${current.opponentNick} is back.`));
          break;

        case 'opponentLeft':
          if (endReasonRef.current === 'fled') {
            // the end screen already says the opponent fled
            updateOnline({ opponentGone: true });
          } else if (current.phase === 'over') {
            updateOnline({
              opponentGone: true,
              notice:
                msg.reason === 'idle'
                  ? 'The room was closed: nobody started a new game.'
                  : `${current.opponentNick} left the game.`,
            });
          } else {
            backToCpu(
              `${current.opponentNick || 'Your friend'} left the game.`,
            );
          }
          break;

        case 'roomState': {
          // After a page reload: rebuild the game from the server
          setGameState((prev) => restoreOnlineGame(prev, msg));
          let phase = msg.status;
          if (msg.status === 'waiting') phase = 'hosting';
          if (msg.status === 'placing' && msg.youAreReady) phase = 'ready';
          const { timer } = msg;
          setOnline({
            ...initialOnline,
            phase,
            roomId: msg.roomId,
            inviteLink: getInviteLink(msg.roomId),
            opponentNick: msg.opponentNick || ENEMY,
            opponentReady: msg.opponentReady,
            placingDeadline:
              timer?.kind === 'placing' ? deadlineIn(timer.remainingMs) : null,
            turnDeadline:
              timer && timer.kind !== 'placing'
                ? deadlineIn(timer.remainingMs)
                : null,
            lastChance: timer?.kind === 'lastChance',
            score: msg.score || null,
          });
          break;
        }

        case 'error':
          if (msg.code === 'notYourTurn' || msg.code === 'badTarget') {
            shotPendingRef.current = false;
          }
          if (msg.code === 'invalidFleet') updateOnline({ phase: 'placing' });
          if (ERROR_NOTICES[msg.code]) {
            updateOnline({ notice: ERROR_NOTICES[msg.code] });
          }
          break;

        default:
          break;
      }
    },
    [
      backToCpu,
      send,
      setGameState,
      signalMatch,
      startOnlineSetup,
      updateOnline,
    ],
  );

  const handleMessageRef = useRef(handleMessage);
  useEffect(() => {
    handleMessageRef.current = handleMessage;
  });

  // ---------- connection ----------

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
    // Before the first connection a failed try is not "offline" yet
    // (the grace timer decides); after it, a lost connection is
    let everConnected = false;

    const stopPing = () => {
      clearInterval(pingTimer);
      clearTimeout(pongTimer);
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
        pingTimer = setInterval(() => {
          ws.send(JSON.stringify({ type: 'ping' }));
          clearTimeout(pongTimer);
          pongTimer = setTimeout(dropDeadConnection, PONG_TIMEOUT_MS);
        }, PING_INTERVAL_MS);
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
        handleMessageRef.current(msg);
      };

      const handleClose = (event) => {
        stopPing();
        if (wsRef.current === ws) wsRef.current = null;
        setConnected(false);
        if (everConnected) setOffline(true);
        setQueue(initialQueue);
        shotPendingRef.current = false;
        if (disposed) return;
        // The same player opened the game in another tab: that tab plays now.
        // No auto-reconnect here, or the two tabs would keep kicking each
        // other out. Coming back to this tab reconnects it (handleVisible).
        if (event.code === CLOSE_OPENED_ELSEWHERE) {
          setOnline((prev) => ({
            ...prev,
            notice: 'The game is open in another tab.',
            noticeTransient: false,
          }));
          return;
        }
        clearTimeout(retryTimer);
        retryTimer = setTimeout(connect, retryDelay);
        retryDelay = Math.min(retryDelay * 2, RECONNECT_MAX_MS);
      };
      ws.onclose = handleClose;
    };

    // Phone back from the background, or the network is back:
    // reconnect right away
    const reconnectNow = () => {
      if (document.visibilityState !== 'visible' || wsRef.current) return;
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

  // ---------- actions for the UI ----------

  // Sounds of these buttons are played by the online menu
  const playWithFriend = useCallback(() => {
    // From the end screen of a closed room: back to a game vs CPU first,
    // like "To battle!" (the end screen belongs to the old room)
    if (onlineRef.current.phase === 'over') {
      stopAllSound();
      playSound('ocean');
      backToCpu();
    }
    send({ type: 'createRoom' });
  }, [send, backToCpu]);

  const joinQueue = useCallback(() => {
    send({ type: 'joinQueue' });
  }, [send]);

  const leaveQueue = useCallback(() => {
    send({ type: 'leaveQueue' });
  }, [send]);

  // Opponent found during a battle vs CPU: switch to the online game
  // (the server answers with matchFound) ...
  const acceptMatch = useCallback(() => {
    playSound('button');
    send({ type: 'acceptMatch' });
    updateOnline({ matchOffer: null });
  }, [send, updateOnline]);

  // ...or stay with the CPU. No answer in time counts as "stay" (server).
  const declineMatch = useCallback(() => {
    playSound('button');
    send({ type: 'declineMatch' });
    updateOnline({ matchOffer: null });
  }, [send, updateOnline]);

  // The server asks before matching us while we fight the CPU in the queue
  const busy =
    queue.inQueue &&
    gameState.started &&
    !gameState.winner &&
    gameState.mode !== MODE_ONLINE;
  useEffect(() => {
    if (connected) send({ type: 'setBusy', busy });
  }, [busy, connected, send]);

  // Info notices hide by themselves; the lines under them show again
  useEffect(() => {
    if (!online.notice || !online.noticeTransient) return;
    const timer = setTimeout(
      () => updateOnline({ notice: null, noticeTransient: false }),
      NOTICE_HIDE_MS,
    );
    return () => clearTimeout(timer);
  }, [online.notice, online.noticeTransient, updateOnline]);

  const ready = useCallback(() => {
    const fleet = getFleetToSend(stateRef.current[PLAYER].shipsStatus);
    send({ type: 'ready', ships: fleet });
    updateOnline({ phase: 'ready', notice: null });
  }, [send, updateOnline]);

  // Time to place ships is over: start with the current placement
  const readyRef = useRef(ready);
  useEffect(() => {
    readyRef.current = ready;
  });
  useEffect(() => {
    if (online.phase !== 'placing' || !online.placingDeadline) return;
    const timer = setTimeout(
      () => readyRef.current(),
      Math.max(0, online.placingDeadline - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [online.phase, online.placingDeadline]);

  const shoot = useCallback(
    (idx) => {
      const state = stateRef.current;
      if (
        state.mode !== MODE_ONLINE ||
        !state.started ||
        state.winner ||
        !state.isPlayerTurn ||
        state[ENEMY].battleField[idx]?.targeted ||
        shotPendingRef.current
      ) {
        return;
      }
      shotPendingRef.current = true;
      send({ type: 'shoot', idx });
    },
    [send],
  );

  const rematch = useCallback(() => {
    playSound('button');
    send({ type: 'rematch' });
    updateOnline({ rematchAsked: true });
  }, [send, updateOnline]);

  const leave = useCallback(() => {
    playSound('button');
    send({ type: 'leave' });
    stopAllSound();
    playSound('ocean');
    backToCpu();
  }, [send, backToCpu]);

  // Stop waiting for a friend; a game vs CPU in progress goes on
  const cancelInvite = useCallback(() => {
    send({ type: 'leave' });
    setOnline(initialOnline);
  }, [send]);

  // Resolves true when the link is in the clipboard
  const copyLink = useCallback(
    () =>
      navigator.clipboard
        ?.writeText(onlineRef.current.inviteLink)
        .then(() => {
          updateOnline({ linkSent: true });
          return true;
        })
        .catch(() => false) ?? Promise.resolve(false),
    [updateOnline],
  );

  // Phones (and some browsers): the system share sheet (messengers etc.)
  const canShare = typeof navigator !== 'undefined' && Boolean(navigator.share);
  const shareLink = useCallback(() => {
    navigator
      .share?.({
        text: 'Join me for a sea battle! ⚓',
        url: onlineRef.current.inviteLink,
      })
      .then(() => updateOnline({ linkSent: true }))
      .catch(() => {});
  }, [updateOnline]);

  const setNick = useCallback(
    (nick) => {
      setProfile((prev) => ({ ...prev, nickError: null }));
      send({ type: 'setNick', nick });
    },
    [send],
  );

  // The tab is looked at again: stop blinking
  useEffect(() => {
    if (!attention) return;
    const stop = () => {
      if (document.visibilityState === 'visible') setAttention(null);
    };
    window.addEventListener('focus', stop);
    document.addEventListener('visibilitychange', stop);
    return () => {
      window.removeEventListener('focus', stop);
      document.removeEventListener('visibilitychange', stop);
    };
  }, [attention]);

  const closeNotice = useCallback(() => {
    updateOnline({ notice: null });
  }, [updateOnline]);

  return {
    ...online,
    available,
    connected,
    offline,
    queue,
    profile,
    attention,
    canShare,
    shareLink,
    setNick,
    playWithFriend,
    joinQueue,
    leaveQueue,
    acceptMatch,
    declineMatch,
    ready,
    shoot,
    rematch,
    leave,
    cancelInvite,
    copyLink,
    closeNotice,
  };
}
