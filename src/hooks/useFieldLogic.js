import { useCallback } from 'react';

import { ENEMY, MODE_ONLINE, PLAYER } from '@/constants';
import { playPlayerShotSounds, playerShoot } from '@/gameLogic';

import { useAutoPlaceShips } from './useAutoPlaceShips';
import { useLatest } from './useLatest';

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

  const stateRef = useLatest(gameState);
  const handleClick = useCallback(
    (idx) => {
      if (isPlayer) return;
      // Online: the shot goes to the server, the result comes back from it
      if (mode === MODE_ONLINE) {
        onlineShoot(idx);
        return;
      }

      const state = stateRef.current;
      if (
        !state.isPlayerTurn ||
        !state.started ||
        state.winner ||
        state[ENEMY].battleField[idx].targeted
      ) {
        return;
      }
      const { changes, result } = playerShoot(state, idx);
      playPlayerShotSounds(result);
      setGameState((prev) => ({ ...prev, ...changes }));
    },
    [isPlayer, setGameState, mode, onlineShoot, stateRef],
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
    // online: a steady frame, the turn is easy to miss there
    underFire: !isPlayer && mode === MODE_ONLINE && isPlayerTurn,
  };
}
