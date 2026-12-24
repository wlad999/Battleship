import { useEffect } from 'react';

import { createRandomBoard } from '@/online/onlineBoard';

// A field without a fleet (the page has just opened, or "To battle!") gets a
// random one. All other changes of a fleet set the board themselves.
export function useAutoPlaceShips({ fieldKey, isEmpty, setGameState }) {
  useEffect(() => {
    if (!isEmpty) return;
    const board = createRandomBoard();
    setGameState((prev) =>
      // A saved battle or fleet was restored just now: keep its ships
      prev[fieldKey].battleField.length ? prev : { ...prev, [fieldKey]: board },
    );
  }, [fieldKey, isEmpty, setGameState]);
}
