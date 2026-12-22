import { useCallback, useEffect, useState } from 'react';

import { playSound } from '@/audio/soundManager';
import { ENEMY, MODE_ONLINE } from '@/constants';
import {
  deadlineIn,
  initialOnline,
  initialQueue,
  transientNotice,
} from '@/online/onlineState';

// Random opponent: the queue, and the "opponent found, switch?" question
// when someone comes while the player fights the CPU
export function useQueue({
  send,
  connected,
  gameState,
  setOnline,
  updateOnline,
  signalMatch,
}) {
  const [queue, setQueue] = useState(initialQueue);

  // Sounds of these two buttons are played by the online menu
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

  // The server asks before matching us while we fight the CPU
  const busy =
    gameState.started && !gameState.winner && gameState.mode !== MODE_ONLINE;
  useEffect(() => {
    if (connected) send({ type: 'setBusy', busy });
  }, [busy, connected, send]);

  // Connection lost: the server forgets the queue too
  const resetQueue = useCallback(() => setQueue(initialQueue), []);

  const handlers = {
    // No room: an offer from before a reconnect is over
    welcome(msg) {
      if (!msg.roomId) updateOnline({ matchOffer: null, waitingFor: null });
    },
    queueStatus(msg) {
      setQueue({ waitingNick: msg.waitingNick, inQueue: msg.inQueue });
    },
    // We wait in the queue and fight the CPU: someone came, switch?
    matchOffer(msg) {
      signalMatch('⚓ Opponent found!');
      setOnline({
        ...initialOnline,
        matchOffer: {
          opponentNick: msg.opponentNick || ENEMY,
          deadline: deadlineIn(msg.timeoutMs),
        },
      });
    },
    // We came to someone busy with the CPU: they decide first
    waitingForConfirm(msg) {
      updateOnline({ waitingFor: msg.opponentNick || ENEMY });
    },
    // They said no (or did not answer): the server put us back in the queue
    matchDeclined(msg) {
      updateOnline({
        waitingFor: null,
        ...transientNotice(
          `${msg.opponentNick || ENEMY} is busy. Searching for another opponent…`,
        ),
      });
    },
    matchCancelled() {
      updateOnline({ matchOffer: null, waitingFor: null });
    },
  };

  return {
    queue,
    joinQueue,
    leaveQueue,
    acceptMatch,
    declineMatch,
    resetQueue,
    handlers,
  };
}
