import { useCallback, useEffect } from 'react';

import { playSound, stopAllSound } from '@/audio/soundManager';
import { ENEMY, PLAYER } from '@/constants';
import { useLatest } from '@/hooks/useLatest';
import {
  createNextBoard,
  createOnlineSetup,
  createPlayerBoard,
  getFleetToSend,
  keepShipsLook,
} from '@/online/onlineBoard';
import { deadlineIn, initialOnline } from '@/online/onlineState';

// From "opponent found" (or a rematch) to the first shot: placing ships,
// its countdown, and the start of the battle (then: useOnlineBattle).
export function useShipPlacement({
  send,
  online,
  gameState,
  setGameState,
  setOnline,
  updateOnline,
  signalMatch,
  takeInvited,
  resetBattle,
  leftRoomRef,
}) {
  const stateRef = useLatest(gameState);

  const startOnlineSetup = useCallback(() => {
    stopAllSound();
    playSound('ocean');
    resetBattle();
    const playerBoard = createNextBoard(stateRef.current);
    setGameState((prev) => createOnlineSetup(prev, playerBoard));
  }, [setGameState, resetBattle, stateRef]);

  const ready = useCallback(() => {
    const fleet = getFleetToSend(stateRef.current[PLAYER].shipsStatus);
    send({ type: 'ready', ships: fleet });
    updateOnline({ phase: 'ready', notice: null });
  }, [send, updateOnline, stateRef]);

  // Time to place ships is over: start with the current placement
  const readyRef = useLatest(ready);
  useEffect(() => {
    if (online.phase !== 'placing' || !online.placingDeadline) return;
    const timer = setTimeout(
      () => readyRef.current(),
      Math.max(0, online.placingDeadline - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [online.phase, online.placingDeadline, readyRef]);

  const handlers = {
    matchFound(msg, current) {
      // The friend came just when we stopped waiting
      if (msg.roomId === leftRoomRef.current) return;
      const opponentNick = msg.opponentNick || ENEMY;
      const invited = takeInvited();
      startOnlineSetup();
      // After the setup: it stops all sounds, the signal has to stay
      signalMatch(
        current.phase === 'hosting'
          ? `⚓ ${opponentNick} joined!`
          : '⚓ Opponent found!',
      );
      setOnline({
        ...initialOnline,
        phase: 'placing',
        roomId: msg.roomId,
        opponentNick,
        invitedBy: invited ? opponentNick : null,
        opponentAway: msg.opponentConnected === false,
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
        [PLAYER]: createPlayerBoard(
          keepShipsLook(msg.yourShips, prev[PLAYER].shipsStatus),
        ),
      }));
      updateOnline({ phase: 'playing', placingDeadline: null });
    },

    rematchStart(msg) {
      startOnlineSetup();
      updateOnline({
        phase: 'placing',
        invitedBy: null,
        opponentReady: false,
        opponentAway: msg.opponentConnected === false,
        rematchAsked: false,
        rematchOffered: false,
        notice: null,
        endReason: null,
        placingDeadline: deadlineIn(msg.placingTimeoutMs),
      });
    },

    error(msg) {
      if (msg.code === 'invalidFleet') {
        updateOnline({
          phase: 'placing',
          notice: 'The server did not accept the ship placement.',
        });
      }
    },
  };

  return { ready, handlers };
}
