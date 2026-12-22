import { useCallback, useState } from 'react';

import {
  FIELD_WIDTH,
  FIRST_COL_NUM,
  FIRST_IDX,
  FIRST_ROW_NUM,
  LAST_COL_NUM,
  LAST_ROW_NUM,
} from '@/constants';
import { getCoordsFromIndex } from '@/utils';

const STEPS = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

// Shooting with the keyboard: Tab goes to the field (to one cell of it, not
// through all 100), arrows move between the cells, Enter or Space shoots.
export function useFieldKeys() {
  // The cell that Tab goes to
  const [activeIdx, setActiveIdx] = useState(FIRST_IDX);

  const handleKeyDown = useCallback(
    (e) => {
      const cells = e.currentTarget.children;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        // holding the key down is one shot
        if (!e.repeat) cells[activeIdx].click();
        return;
      }
      const step = STEPS[e.key];
      if (!step) return;
      e.preventDefault(); // no page scroll
      const [row, col] = getCoordsFromIndex(activeIdx);
      const nextIdx =
        clamp(row + step[0], FIRST_ROW_NUM, LAST_ROW_NUM) * FIELD_WIDTH +
        clamp(col + step[1], FIRST_COL_NUM, LAST_COL_NUM);
      setActiveIdx(nextIdx);
      cells[nextIdx].focus();
    },
    [activeIdx],
  );

  // A mouse click moves the active cell too
  const handleFocus = useCallback((e) => {
    const idx = [...e.currentTarget.children].indexOf(e.target);
    if (idx >= 0) setActiveIdx(idx);
  }, []);

  return { activeIdx, handleKeyDown, handleFocus };
}
