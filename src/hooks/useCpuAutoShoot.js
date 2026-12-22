import { useEffect } from 'react';

import { MODE_ONLINE, PLAYER } from '@/constants';
import { cpuShoot, isGameOver } from '@/gameLogic';

export function useCpuAutoShoot({ gameState, setGameState }) {
  const { winner, isPlayerTurn, nextCpuShoot, shootDelay, mode } = gameState;
  const { shipsStatus } = gameState[PLAYER];

  useEffect(() => {
    const hasGameEnded = isGameOver(shipsStatus);
    //return from function if game is over to avoid extra shot
    if (mode === MODE_ONLINE || winner || isPlayerTurn || hasGameEnded) {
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
    // mode: an online match cancels the shot the CPU was about to make
  }, [isPlayerTurn, nextCpuShoot, mode]);
}
