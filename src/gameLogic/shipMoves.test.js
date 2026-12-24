import { describe, expect, it } from 'vitest';

import { getCoordsFromIndex } from '@/utils';

import { getShipPlace, keepInField, moveShip, turnPlace } from './shipMoves';
import { placeShipsOnField } from './shipPlacement';

const makeFleet = (...ships) =>
  Object.fromEntries(
    ships.map((cells, i) => [`s${i}`, { id: `s${i}`, cells }]),
  );
const cellsOf = (ships, shipId) => ships.find(({ id }) => id === shipId).cells;

function isTouching(a, b) {
  return a.some((x) =>
    b.some((y) => {
      const [xRow, xCol] = getCoordsFromIndex(x);
      const [yRow, yCol] = getCoordsFromIndex(y);
      return Math.abs(xRow - yRow) <= 1 && Math.abs(xCol - yCol) <= 1;
    }),
  );
}

describe('moveShip', () => {
  it('moves only the ship when the place is free', () => {
    const fleet = makeFleet([0, 1, 2], [90]);
    const ships = moveShip(fleet, 's0', {
      size: 3,
      row: 4,
      col: 4,
      isVertical: false,
    });
    expect(cellsOf(ships, 's0')).toEqual([44, 45, 46]);
    expect(cellsOf(ships, 's1')).toEqual([90]);
  });

  it('pushes away a ship it lands next to, to the nearest free place', () => {
    // s1 stands right under the new place, so one row down is enough
    const fleet = makeFleet([0, 1, 2], [54, 55, 56], [99]);
    const ships = moveShip(fleet, 's0', {
      size: 3,
      row: 4,
      col: 4,
      isVertical: false,
    });
    expect(cellsOf(ships, 's0')).toEqual([44, 45, 46]);
    expect(cellsOf(ships, 's1')).toEqual([64, 65, 66]);
    expect(cellsOf(ships, 's2')).toEqual([99]);
  });

  it('keeps a legal fleet after any move', () => {
    for (let game = 0; game < 30; game++) {
      let fleet = placeShipsOnField().shipsStatus;
      const sizes = Object.values(fleet).map(({ cells }) => cells.length);
      for (let step = 0; step < 10; step++) {
        const ids = Object.keys(fleet);
        const id = ids[Math.floor(Math.random() * ids.length)];
        const place = keepInField({
          ...getShipPlace(fleet[id]),
          row: Math.floor(Math.random() * 10),
          col: Math.floor(Math.random() * 10),
          isVertical: Math.random() < 0.5,
        });
        const ships = moveShip(fleet, id, place);

        expect(ships.map(({ cells }) => cells.length)).toEqual(sizes);
        expect(cellsOf(ships, id)[0]).toBe(place.row * 10 + place.col);
        ships.forEach((ship, i) => {
          ships.slice(i + 1).forEach((other) => {
            expect(isTouching(ship.cells, other.cells)).toBe(false);
          });
        });
        fleet = Object.fromEntries(ships.map((ship) => [ship.id, ship]));
      }
    }
  });
});

describe('turnPlace', () => {
  it('turns around the touched cell', () => {
    const place = { size: 3, row: 3, col: 5, isVertical: true };
    expect(turnPlace(place, 1)).toEqual({
      size: 3,
      row: 4,
      col: 4,
      isVertical: false,
    });
  });

  it('stays inside the field at the edge', () => {
    const place = { size: 4, row: 2, col: 9, isVertical: true };
    expect(turnPlace(place, 0)).toMatchObject({ row: 2, col: 6 });
  });
});
