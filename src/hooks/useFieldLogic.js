import { useCallback } from 'react';

import { ENEMY, MODE_ONLINE, PLAYER } from '@/constants';
import { playerShoot } from '@/gameLogic';

import { useAutoPlaceShips } from './useAutoPlaceShips';

export function useFieldLogic({
  isPlayer = false,
  gameState,
  setGameState,
  onlineShoot,
}) {
  const fieldKey = isPlayer ? PLAYER : ENEMY;
  const fieldState = gameState[fieldKey];
  const { battleField, shipsStatus, lastHitId } = fieldState;

  const { isPlayerTurn, winner, placeShips, started, showShips, mode } =
    gameState;

  useAutoPlaceShips({
    isPlayer,
    placeShips,
    started,
    fieldKey,
    setGameState,
    mode,
  });

  const handleClick = useCallback(
    (idx) => {
      if (isPlayer) return;
      // Online: the shot goes to the server, the result comes back from it
      if (mode === MODE_ONLINE) {
        onlineShoot(idx);
        return;
      }

      setGameState((prevGameState) => {
        const { battleField: prevBattleField } = prevGameState[fieldKey];

        if (
          !prevGameState.isPlayerTurn ||
          !prevGameState.started ||
          prevGameState.winner ||
          prevBattleField[idx].targeted
        ) {
          return prevGameState;
        }
        return playerShoot(prevGameState, idx);
      });
    },
    [isPlayer, fieldKey, setGameState, mode, onlineShoot],
  );

  return {
    isPlayer,
    battleField,
    shipsStatus,
    lastHitId,
    started,
    isPlayerTurn,
    showShips,
    handleClick,
    winner,
  };
}
