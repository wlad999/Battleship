import { describe, expect, it } from 'vitest';

import { generateEmptyArray } from '@/utils';

import {
  applyShotToFleet,
  isShipDestroyed,
  updateShipStatus,
} from './shotProcessor';

// A field with one horizontal ship "2-1" on cells 0 and 1
function fieldWithShip() {
  const field = generateEmptyArray();
  field[0] = { ...field[0], shipId: '2-1' };
  field[1] = { ...field[1], shipId: '2-1' };
  const shipsStatus = {
    '2-1': { id: '2-1', cells: [0, 1], isDestroyed: false },
  };
  return { field, shipsStatus };
}

describe('applyShotToFleet', () => {
  it('reports a miss and keeps the fleet status object', () => {
    const { field, shipsStatus } = fieldWithShip();
    const out = applyShotToFleet(field, shipsStatus, 50);

    expect(out.result).toBe('miss');
    expect(out.battleField[50].targeted).toBe(true);
    // unchanged fleet: same object, so React does not re-render it
    expect(out.shipsStatus).toBe(shipsStatus);
  });

  it('reports a hit while the ship still has cells left', () => {
    const { field, shipsStatus } = fieldWithShip();
    const out = applyShotToFleet(field, shipsStatus, 0);

    expect(out.result).toBe('hit');
    expect(out.battleField[0].targeted).toBe(true);
    expect(out.shipsStatus['2-1'].isDestroyed).toBe(false);
  });

  it('reports a sunk ship and marks the cells around it', () => {
    const { field, shipsStatus } = fieldWithShip();
    const afterFirst = applyShotToFleet(field, shipsStatus, 0);
    const out = applyShotToFleet(
      afterFirst.battleField,
      afterFirst.shipsStatus,
      1,
    );

    expect(out.result).toBe('sunk');
    expect(out.shipSize).toBe(2);
    expect(out.shipsStatus['2-1'].isDestroyed).toBe(true);
    // the cell diagonally next to the sunk ship is now off-limits for the CPU
    expect(out.battleField[11].nextToDestroyedShip).toBe(true);
  });
});

describe('ship status helpers', () => {
  it('isShipDestroyed is true only when every cell is hit', () => {
    const field = generateEmptyArray();
    const ship = { id: '2-1', cells: [0, 1], isDestroyed: false };
    field[0] = { ...field[0], targeted: true };
    expect(isShipDestroyed(ship, field)).toBe(false);
    field[1] = { ...field[1], targeted: true };
    expect(isShipDestroyed(ship, field)).toBe(true);
  });

  it('updateShipStatus returns the same object when nothing changed', () => {
    const field = generateEmptyArray();
    const shipsStatus = {
      '2-1': { id: '2-1', cells: [0, 1], isDestroyed: false },
    };
    // only one cell hit: still afloat, so the same object comes back
    field[0] = { ...field[0], targeted: true };
    expect(updateShipStatus('2-1', field, shipsStatus)).toBe(shipsStatus);
  });
});
