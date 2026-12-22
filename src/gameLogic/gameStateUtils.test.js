import { describe, expect, it } from 'vitest';

import { groupAndSortShips, isGameOver } from './gameStateUtils';

describe('isGameOver', () => {
  it('is true only when every ship is destroyed', () => {
    expect(
      isGameOver({
        a: { isDestroyed: true },
        b: { isDestroyed: true },
      }),
    ).toBe(true);

    expect(
      isGameOver({
        a: { isDestroyed: true },
        b: { isDestroyed: false },
      }),
    ).toBe(false);
  });
});

describe('groupAndSortShips', () => {
  it('groups by size (big first) and puts alive ships before destroyed', () => {
    const shipsStatus = {
      s1: { id: 's1', cells: [0], isDestroyed: true },
      s2: { id: 's2', cells: [1], isDestroyed: false },
      big: { id: 'big', cells: [2, 3, 4], isDestroyed: false },
      mid: { id: 'mid', cells: [5, 6], isDestroyed: false },
    };

    const groups = groupAndSortShips(shipsStatus);

    // one group per size, largest size first: 3, 2, 1
    expect(groups.map((g) => g[0].cells.length)).toEqual([3, 2, 1]);
    // in the size-1 group the alive ship comes before the destroyed one
    const singles = groups[2];
    expect(singles.map((ship) => ship.isDestroyed)).toEqual([false, true]);
  });
});
