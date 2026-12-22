import { describe, expect, it } from 'vitest';

import { FIELD_WIDTH, shipsConfig } from '@/constants';
import { placeShipsOnField } from '@/gameLogic';
import { generateEmptyArray } from '@/utils';

import { getFieldWithShipBuffer } from './shipPlacement';

// How many ships of each size there should be, e.g. { 4: 1, 3: 2, ... }
const expectedBySize = Object.fromEntries(
  shipsConfig.map(({ size, count }) => [size, count]),
);

// The 8 cells around a cell (also diagonal), staying on the 10x10 field
function neighbors(idx) {
  const row = Math.floor(idx / FIELD_WIDTH);
  const col = idx % FIELD_WIDTH;
  const result = [];
  for (let r = row - 1; r <= row + 1; r++) {
    for (let c = col - 1; c <= col + 1; c++) {
      if (r === row && c === col) continue;
      if (r < 0 || r >= FIELD_WIDTH || c < 0 || c >= FIELD_WIDTH) continue;
      result.push(r * FIELD_WIDTH + c);
    }
  }
  return result;
}

// A ship's cells must be a straight line of neighbours (no bends, no wrap)
function isStraightLine(cells) {
  const sorted = [...cells].sort((a, b) => a - b);
  const horizontal = sorted.every(
    (idx, i) => i === 0 || idx === sorted[i - 1] + 1,
  );
  const sameRow = sorted.every(
    (idx) =>
      Math.floor(idx / FIELD_WIDTH) === Math.floor(sorted[0] / FIELD_WIDTH),
  );
  const vertical = sorted.every(
    (idx, i) => i === 0 || idx === sorted[i - 1] + FIELD_WIDTH,
  );
  return (horizontal && sameRow) || vertical;
}

describe('placeShipsOnField', () => {
  // Placement is random, so check many layouts
  it('always places the full fleet, correct sizes, on a 100-cell field', () => {
    for (let run = 0; run < 100; run++) {
      const { shipsStatus, filledField } = placeShipsOnField();

      expect(filledField).toHaveLength(100);

      const bySize = {};
      for (const ship of Object.values(shipsStatus)) {
        const size = ship.cells.length;
        bySize[size] = (bySize[size] || 0) + 1;
        expect(isStraightLine(ship.cells)).toBe(true);
        for (const idx of ship.cells) {
          expect(idx).toBeGreaterThanOrEqual(0);
          expect(idx).toBeLessThan(100);
          expect(filledField[idx].shipId).toBe(ship.id);
        }
      }
      expect(bySize).toEqual(expectedBySize);
    }
  });

  it('never lets two ships touch, even at a corner', () => {
    for (let run = 0; run < 100; run++) {
      const { filledField } = placeShipsOnField();
      for (let idx = 0; idx < filledField.length; idx++) {
        const shipId = filledField[idx].shipId;
        if (!shipId) continue;
        for (const n of neighbors(idx)) {
          const other = filledField[n].shipId;
          if (other) expect(other).toBe(shipId);
        }
      }
    }
  });
});

describe('getFieldWithShipBuffer', () => {
  it('marks the cells around a ship and leaves the field unchanged for an empty ship', () => {
    const field = generateEmptyArray();
    // horizontal ship on cells 11, 12
    const withBuffer = getFieldWithShipBuffer(field, [11, 12]);

    // a cell next to the ship is marked, the ship cells are not
    expect(withBuffer[1].nextToShipCell).toBe(true); // above cell 11
    expect(withBuffer[13].nextToShipCell).toBe(true); // right of cell 12
    expect(withBuffer[11].nextToShipCell).toBeFalsy();

    // no ship cells: a shallow copy, nothing marked
    const untouched = getFieldWithShipBuffer(field, []);
    expect(untouched.some((cell) => cell.nextToShipCell)).toBe(false);
  });
});
