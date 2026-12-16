import { useEffect } from 'react';

import { ENEMY, PLAYER } from '@/constants';
import { isGameOver } from '@/gameLogic';

export function useGameOverCheck({ gameState, setGameState }) {
  const { battleField: enemyField, shipsStatus: enemyShips } = gameState[ENEMY];
  const { battleField: playerField, shipsStatus: playerShips } =
    gameState[PLAYER];

  useEffect(() => {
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
  }, [enemyField, enemyShips, playerField, playerShips]);
}
