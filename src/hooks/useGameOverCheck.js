import { useEffect } from 'react';

import { ENEMY, MODE_ONLINE, PLAYER } from '@/constants';
import { isGameOver } from '@/gameLogic';

export function useGameOverCheck({ gameState, setGameState }) {
  const { mode } = gameState;
  const { battleField: enemyField, shipsStatus: enemyShips } = gameState[ENEMY];
  const { battleField: playerField, shipsStatus: playerShips } =
    gameState[PLAYER];

  useEffect(() => {
    // Online: the server says who won
    if (mode === MODE_ONLINE) return;

    let winner = null;
    // all enemy ships destroyed -> player wins
    if (enemyField.length && isGameOver(enemyShips)) {
      winner = PLAYER;
    } else if (playerField.length && isGameOver(playerShips)) {
      // all player ships destroyed -> CPU wins
      winner = ENEMY;
    }
    if (winner) {
      setGameState((prev) => ({
        ...prev,
        winner,
      }));
    }
  }, [mode, enemyField, enemyShips, playerField, playerShips, setGameState]);
}
