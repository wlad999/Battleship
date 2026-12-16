import { useEffect } from 'react';

import { PLAYER } from '@/constants';
import { cpuShoot, isGameOver } from '@/gameLogic';

export function useCpuAutoShoot({
  isPlayer,
  winner,
  isPlayerTurn,
  shipsStatus,
  shootDelay,
  gameState,
  setGameState,
  nextCpuShoot,
}) {
  useEffect(() => {
    const hasGameEnded = isGameOver(shipsStatus);
    //return from function if game is over to avoid extra shot
    // shout on the player's field only
    if (!isPlayer || winner || isPlayerTurn || hasGameEnded) {
      return;
    }

    const timer = setTimeout(() => {
      const shot = cpuShoot(gameState);
      // apply only what the CPU shot changes, keep the rest of the current state
      // (e.g. a fire delay changed while the CPU was waiting)
      setGameState((prev) => ({
        ...prev,
        [PLAYER]: shot[PLAYER],
        huntingHistory: shot.huntingHistory,
        nextCpuShoot: shot.nextCpuShoot,
        isPlayerTurn: shot.isPlayerTurn,
      }));
    }, shootDelay);

    return () => clearTimeout(timer);
  }, [isPlayerTurn, nextCpuShoot]);
}
