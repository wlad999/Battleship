import { useCallback, useEffect, useRef } from 'react';

import { playSound, stopAllSound } from '@/audio/soundManager';
import { ENEMY, MODE_ONLINE, PLAYER } from '@/constants';
import { playIncomingShotSounds, playPlayerShotSounds } from '@/gameLogic';
import {
  applyShotToEnemy,
  applyShotToPlayer,
  createOnlineSetup,
  createPlayerBoard,
  createRandomBoard,
  getFleetToSend,
  restoreOnlineGame,
  revealEnemyFleet,
} from '@/online/onlineBoard';
import {
  deadlineIn,
  initialOnline,
  onlineFromRoomState,
} from '@/online/onlineState';

// The online battle itself: ship placement, shots, turn timer, game over,
// score, rematch, leaving, and the game restored after a page reload.
// The server decides every shot; this turns its answers into gameState.
export function useOnlineBattle({
  send,
  leaveRoom,
  leftRoomRef,
  online,
  gameState,
  setGameState,
  setOnline,
  updateOnline,
  backToCpu,
  signalMatch,
  takeInvited,
}) {
  // Latest game state for the callbacks
  const stateRef = useRef(gameState);
  useEffect(() => {
    stateRef.current = gameState;
  });
  // A shot is sent and its result has not come back yet (blocks double taps)
  const shotPendingRef = useRef(false);
  // Reason of the game that just ended (read before the next render)
  const endReasonRef = useRef(null);

  const startOnlineSetup = useCallback(() => {
    stopAllSound();
    playSound('ocean');
    shotPendingRef.current = false;
    endReasonRef.current = null;
    const playerBoard = createRandomBoard();
    setGameState((prev) => createOnlineSetup(prev, playerBoard));
  }, [setGameState]);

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
      // no connection: nothing was sent, no answer to wait for
      shotPendingRef.current = send({ type: 'shoot', idx });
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
    leaveRoom();
    stopAllSound();
    playSound('ocean');
    backToCpu();
  }, [leaveRoom, backToCpu]);

  // Connection lost: the sent shot will not get an answer
  const resetShot = useCallback(() => {
    shotPendingRef.current = false;
  }, []);

  const handlers = {
    welcome(msg, current) {
      // The room of a finished game is closed: keep the end screen
      if (!msg.roomId && current.phase === 'over') {
        updateOnline({ opponentGone: true });
        return;
      }
      // The server lost our game (restart) or never had it
      // (a lost link while hosting: useInvite)
      if (
        !msg.roomId &&
        current.phase !== 'off' &&
        current.phase !== 'hosting'
      ) {
        backToCpu('Connection to the game was lost. Start a new one.');
      }
    },

    matchFound(msg, current) {
      const opponentNick = msg.opponentNick || ENEMY;
      signalMatch(
        current.phase === 'hosting'
          ? `⚓ ${opponentNick} joined!`
          : '⚓ Opponent found!',
      );
      const invited = takeInvited();
      startOnlineSetup();
      setOnline({
        ...initialOnline,
        phase: 'placing',
        roomId: msg.roomId,
        opponentNick,
        invitedBy: invited ? opponentNick : null,
        placingDeadline: deadlineIn(msg.placingTimeoutMs),
      });
    },

    opponentReady() {
      updateOnline({ opponentReady: true });
    },

    gameStart(msg) {
      // Own board = the ships the server plays with (it places them
      // itself if ours came too late)
      setGameState((prev) => ({
        ...prev,
        started: true,
        isPlayerTurn: msg.yourTurn,
        [PLAYER]: createPlayerBoard(msg.yourShips),
      }));
      updateOnline({ phase: 'playing', placingDeadline: null });
    },

    turnTimer(msg) {
      updateOnline({
        turnDeadline: deadlineIn(msg.remainingMs),
        lastChance: msg.kind === 'lastChance',
      });
    },

    shotResult(msg) {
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
    },

    gameOver(msg) {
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
    },

    rematchRequested() {
      updateOnline({ rematchOffered: true });
    },

    rematchStart(msg) {
      startOnlineSetup();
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
    },

    // After a page reload or a reconnect: rebuild the game from the server
    roomState(msg) {
      // We left this room while there was no connection
      if (msg.roomId === leftRoomRef.current) {
        leftRoomRef.current = null;
        send({ type: 'leave' });
        return;
      }
      // Still waiting for a friend: a battle vs CPU goes on
      if (msg.status === 'waiting') {
        setOnline((prev) => ({
          ...onlineFromRoomState(msg),
          linkSent: prev.linkSent,
        }));
        return;
      }
      shotPendingRef.current = false;
      const newBoard = createRandomBoard();
      setGameState((prev) => restoreOnlineGame(prev, msg, newBoard));
      setOnline(onlineFromRoomState(msg));
    },

    error(msg) {
      if (msg.code === 'notYourTurn' || msg.code === 'badTarget') {
        shotPendingRef.current = false;
      }
      if (msg.code === 'invalidFleet') {
        updateOnline({
          phase: 'placing',
          notice: 'The server did not accept the ship placement.',
        });
      }
    },
  };

  return { ready, shoot, rematch, leave, resetShot, endReasonRef, handlers };
}
