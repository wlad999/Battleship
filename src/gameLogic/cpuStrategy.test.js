import { afterEach, describe, expect, it, vi } from 'vitest';

import { PLAYER } from '@/constants';
import { cpuShoot } from '@/gameLogic';
import { generateEmptyArray } from '@/utils';

// No real audio in tests
vi.mock('@/audio/soundManager.js', () => ({
  playSound: vi.fn(),
  stopSound: vi.fn(),
}));

afterEach(() => vi.restoreAllMocks());

// A player board with no ships placed; pass the pieces cpuShoot reads
function emptyBoardState(extra = {}) {
  return {
    [PLAYER]: { battleField: generateEmptyArray(), shipsStatus: {} },
    huntingHistory: null,
    nextCpuShoot: 0,
    ...extra,
  };
}

describe('cpuShoot', () => {
  it('first shot picks a free cell at random', () => {
    // Math.random -> 0 makes "random" pick the first free cell (index 0)
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const out = cpuShoot(emptyBoardState());
    expect(out[PLAYER].lastHitId).toBe(0);
  });

  it('never shoots a cell that is already hit or next to a sunk ship', () => {
    const battleField = generateEmptyArray();
    // only cells 90..99 are left, and 95 is blocked (next to a sunk ship)
    for (let idx = 0; idx < 90; idx++) {
      battleField[idx] = { ...battleField[idx], targeted: true };
    }
    battleField[95] = { ...battleField[95], nextToDestroyedShip: true };
    const allowed = new Set([90, 91, 92, 93, 94, 96, 97, 98, 99]);

    for (let run = 0; run < 200; run++) {
      const out = cpuShoot({
        [PLAYER]: { battleField, shipsStatus: {} },
        huntingHistory: null,
        nextCpuShoot: 0,
      });
      expect(allowed.has(out[PLAYER].lastHitId)).toBe(true);
    }
  });

  it('after two hits in a row it keeps firing along the ship and finishes it', () => {
    // ship "3-1" on cells 11, 12, 13; the first two are already hit
    const battleField = generateEmptyArray();
    for (const idx of [11, 12, 13]) {
      battleField[idx] = { ...battleField[idx], shipId: '3-1' };
    }
    battleField[11] = { ...battleField[11], targeted: true };
    battleField[12] = { ...battleField[12], targeted: true };

    const out = cpuShoot({
      [PLAYER]: {
        battleField,
        shipsStatus: {
          '3-1': { id: '3-1', cells: [11, 12, 13], isDestroyed: false },
        },
      },
      huntingHistory: { targetedShipParts: [11, 12], availableCells: [] },
      nextCpuShoot: 2,
    });

    // it shoots the next cell in line (13), sinks the ship and ends the hunt
    expect(out[PLAYER].lastHitId).toBe(13);
    expect(out[PLAYER].shipsStatus['3-1'].isDestroyed).toBe(true);
    expect(out.huntingHistory).toBeNull();
  });
});
