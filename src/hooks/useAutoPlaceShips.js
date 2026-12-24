import { useEffect } from 'react';

import { MODE_ONLINE } from '@/constants';
import { placeShipsOnField } from '@/gameLogic';

import { useLatest } from './useLatest';

export function useAutoPlaceShips({
  isPlayer,
  placeShips,
  started,
  fieldKey,
  setGameState,
  mode,
}) {
  // Not a reason to place ships again: whoever changes the mode sets the boards
  const modeRef = useLatest(mode);

  useEffect(() => {
    if ((!isPlayer && placeShips !== null) || started) {
      return;
    }
    // Online: the enemy fleet is on the server, not here
    if (!isPlayer && modeRef.current === MODE_ONLINE) return;

    const { shipsStatus, filledField } = placeShipsOnField();
    setGameState((prev) => {
      // A saved battle was restored just now (useSavedBattle): keep its ships
      if (prev.started) return prev;
      return {
        ...prev,
        [fieldKey]: {
          ...prev[fieldKey],
          battleField: filledField,
          shipsStatus,
        },
      };
    });
  }, [placeShips, started, isPlayer, fieldKey, setGameState, modeRef]);
}
