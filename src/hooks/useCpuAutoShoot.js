import { useEffect } from 'react';

import { MODE_ONLINE, PLAYER } from '@/constants';
import { cpuShoot, isGameOver } from '@/gameLogic';

import { useLatest } from './useLatest';

export function useCpuAutoShoot({ gameState, setGameState }) {
  const { isPlayerTurn, nextCpuShoot, mode } = gameState;
  const stateRef = useLatest(gameState);

  // Runs once per CPU shot: when its turn comes, after each of its hits
  // (nextCpuShoot), and when the mode changes (an online match cancels the
  // shot the CPU was about to make)
  useEffect(() => {
    const { winner, shootDelay } = stateRef.current;
    const { shipsStatus } = stateRef.current[PLAYER];
    const hasGameEnded = isGameOver(shipsStatus);
    //return from function if game is over to avoid extra shot
    if (mode === MODE_ONLINE || winner || isPlayerTurn || hasGameEnded) {
      return;
    }

    const timer = setTimeout(() => {
      const shot = cpuShoot(stateRef.current);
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
  }, [isPlayerTurn, nextCpuShoot, mode, setGameState, stateRef]);
}
