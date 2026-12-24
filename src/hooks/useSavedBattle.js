import { useEffect } from 'react';

import { ENEMY, FIELD_SIZE, MODE_CPU, PLAYER } from '@/constants';

const KEY = 'cpuBattle';

// sessionStorage: every tab has its own battle, and closing the tab ends it.
// It can be blocked in the browser: then nothing is saved, the game works.
function readBattle() {
  try {
    const battle = JSON.parse(sessionStorage.getItem(KEY));
    const isComplete = [PLAYER, ENEMY].every(
      (side) =>
        battle?.[side]?.battleField?.length === FIELD_SIZE &&
        battle[side].shipsStatus,
    );
    return isComplete ? battle : null;
  } catch {
    return null;
  }
}

function writeBattle(battle) {
  try {
    if (battle) sessionStorage.setItem(KEY, JSON.stringify(battle));
    else sessionStorage.removeItem(KEY);
  } catch {}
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
      writeBattle(null);
      return;
    }
    writeBattle({
      ...gameState,
      // no wave from the last shot after the reload
      [PLAYER]: { ...gameState[PLAYER], lastHitId: null },
      [ENEMY]: { ...gameState[ENEMY], lastHitId: null },
    });
  }, [gameState]);
}
