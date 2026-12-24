import { useEffect } from 'react';

import { ENEMY, FIELD_SIZE, MODE_CPU, PLAYER } from '@/constants';
import { readSession, writeSession } from '@/utils';

const KEY = 'cpuBattle';

function readBattle() {
  const battle = readSession(KEY);
  const isComplete = [PLAYER, ENEMY].every(
    (side) =>
      battle?.[side]?.battleField?.length === FIELD_SIZE &&
      battle[side].shipsStatus,
  );
  return isComplete ? battle : null;
}

// A battle vs CPU goes on after a page reload. Online games come back from
// the server (roomState).
export function useSavedBattle({ gameState, setGameState }) {
  // Must stay before the saving effect: that one clears the storage while no
  // battle is running, as on the first render
  useEffect(() => {
    const battle = readBattle();
    if (battle) setGameState(battle);
  }, [setGameState]);

  useEffect(() => {
    const { mode, started, winner } = gameState;
    const isRunning = mode === MODE_CPU && started && !winner;
    if (!isRunning) {
      writeSession(KEY, null);
      return;
    }
    writeSession(KEY, {
      ...gameState,
      // no wave from the last shot after the reload
      [PLAYER]: { ...gameState[PLAYER], lastHitId: null },
      [ENEMY]: { ...gameState[ENEMY], lastHitId: null },
    });
  }, [gameState]);
}
