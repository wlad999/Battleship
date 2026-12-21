import { useEffect } from 'react';

import { MODE_ONLINE } from '@/constants';
import { placeShipsOnField } from '@/gameLogic';

export function useAutoPlaceShips({
  isPlayer,
  placeShips,
  started,
  fieldKey,
  setGameState,
  mode,
}) {
  useEffect(() => {
    if ((!isPlayer && placeShips !== null) || started) {
      return;
    }
    // Online: the enemy fleet is on the server, not here
    if (!isPlayer && mode === MODE_ONLINE) return;

    const { shipsStatus, filledField } = placeShipsOnField();
    setGameState((prev) => ({
      ...prev,
      [fieldKey]: {
        ...prev[fieldKey],
        battleField: filledField,
        shipsStatus,
      },
    }));
  }, [placeShips, started, isPlayer]);
}
