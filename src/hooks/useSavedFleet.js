import { useEffect } from 'react';

import { PLAYER } from '@/constants';
import { createPlayerBoard } from '@/online/onlineBoard';
import { readSession, writeSession } from '@/utils';

const KEY = 'fleet';

// Ships placed before the battle stay where they are after a page reload.
// During a battle they are saved with it (useSavedBattle) or on the server.
export function useSavedFleet({ gameState, setGameState }) {
  // Must stay before the saving effect, like in useSavedBattle
  useEffect(() => {
    const ships = readSession(KEY);
    if (!ships?.length) return;
    setGameState((prev) => ({ ...prev, [PLAYER]: createPlayerBoard(ships) }));
  }, [setGameState]);

  const { started } = gameState;
  const { shipsStatus } = gameState[PLAYER];
  useEffect(() => {
    const ships = Object.values(shipsStatus);
    if (started) writeSession(KEY, null);
    // no ships yet: the first render, keep what is saved
    else if (ships.length) writeSession(KEY, ships);
  }, [started, shipsStatus]);
}
