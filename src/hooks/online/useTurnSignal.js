import { useEffect } from 'react';

import { MODE_ONLINE } from '@/constants';

// Online the turn may come while the player looks away: a short sound and,
// in another tab, a "Your turn!" title that goes away when the turn is over
export function useTurnSignal({ gameState, signal, clearSignal }) {
  const { mode, started, winner, isPlayerTurn } = gameState;
  const myTurn = mode === MODE_ONLINE && started && !winner && isPlayerTurn;

  useEffect(() => {
    if (!myTurn) return;
    signal('Your turn!', 'turn');
    return clearSignal;
  }, [myTurn, signal, clearSignal]);
}
