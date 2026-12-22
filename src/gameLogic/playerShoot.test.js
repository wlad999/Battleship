import { describe, expect, it, vi } from 'vitest';

import { ENEMY } from '@/constants';
import { generateEmptyArray } from '@/utils';

import { playerShoot } from './playerShoot';

// No real audio in tests
vi.mock('@/audio/soundManager.js', () => ({
  playSound: vi.fn(),
  stopSound: vi.fn(),
}));

// Game state with one enemy ship "2-1" on cells 0 and 1
function stateWithEnemyShip() {
  const battleField = generateEmptyArray();
  battleField[0] = { ...battleField[0], shipId: '2-1' };
  battleField[1] = { ...battleField[1], shipId: '2-1' };
  return {
    [ENEMY]: {
      battleField,
      shipsStatus: { '2-1': { id: '2-1', cells: [0, 1], isDestroyed: false } },
      lastHitId: null,
    },
  };
}

describe('playerShoot', () => {
  it('a miss passes the turn to the CPU', () => {
    const { changes: out, result } = playerShoot(stateWithEnemyShip(), 50);
    expect(result).toBe('miss');
    expect(out.isPlayerTurn).toBe(false);
    expect(out[ENEMY].battleField[50].targeted).toBe(true);
    expect(out[ENEMY].lastHitId).toBe(50);
  });

  it('a hit keeps the turn with the player', () => {
    const { changes: out, result } = playerShoot(stateWithEnemyShip(), 0);
    expect(result).toBe('hit');
    expect(out.isPlayerTurn).toBe(true);
    expect(out[ENEMY].shipsStatus['2-1'].isDestroyed).toBe(false);
  });

  it('the last hit sinks the ship and keeps the turn', () => {
    const { changes: afterFirst } = playerShoot(stateWithEnemyShip(), 0);
    const { changes: out, result } = playerShoot(afterFirst, 1);
    expect(result).toBe('sunk');
    expect(out.isPlayerTurn).toBe(true);
    expect(out[ENEMY].shipsStatus['2-1'].isDestroyed).toBe(true);
  });
});
