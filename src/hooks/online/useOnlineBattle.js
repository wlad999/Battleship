import { useCallback, useRef } from 'react';

import { playSound, stopAllSound } from '@/audio/soundManager';
import { ENEMY, MODE_ONLINE, PLAYER } from '@/constants';
import { playIncomingShotSounds, playPlayerShotSounds } from '@/gameLogic';
import { useLatest } from '@/hooks/useLatest';
import {
  applyShotToEnemy,
  applyShotToPlayer,
  createNextBoard,
  restoreOnlineGame,
  revealEnemyFleet,
} from '@/online/onlineBoard';
import { deadlineIn, onlineFromRoomState } from '@/online/onlineState';

// The online battle itself: shots, turn timer, game over, score, asking for
// a rematch, leaving, and the game restored after a page reload.
// Placing ships before it: useShipPlacement.
// The server decides every shot; this turns its answers into gameState.
export function useOnlineBattle({
  send,
  leaveRoom,
  leftRoomRef,
  gameState,
  setGameState,
  setOnline,
  updateOnline,
  backToCpu,
}) {
  const stateRef = useLatest(gameState);
  // A shot is sent and its result has not come back yet (blocks double taps)
  const shotPendingRef = useRef(false);
  // Reason of the game that just ended (read before the next render)
  const endReasonRef = useRef(null);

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
    [send, stateRef],
  );

  // The server answers with gameOver, like after any lost battle
  const surrender = useCallback(() => send({ type: 'surrender' }), [send]);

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

  // A new game: nothing is left from the previous one
  const resetBattle = useCallback(() => {
    shotPendingRef.current = false;
    endReasonRef.current = null;
  }, []);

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
        opponentAway: false,
        notice: null,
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
      const newBoard = createNextBoard(stateRef.current);
      setGameState((prev) => restoreOnlineGame(prev, msg, newBoard));
      setOnline(onlineFromRoomState(msg));
    },

    error(msg) {
      if (msg.code === 'notYourTurn' || msg.code === 'badTarget') {
        shotPendingRef.current = false;
      }
    },
  };

  return {
    shoot,
    surrender,
    rematch,
    leave,
    resetBattle,
    resetShot,
    endReasonRef,
    handlers,
  };
}
