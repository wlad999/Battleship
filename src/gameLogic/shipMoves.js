import { FIELD_WIDTH } from '@/constants';
import { getCoordsFromIndex } from '@/utils';

// Moving ships by hand before the battle.
// place: where a ship stands, { size, row, col, isVertical }, row and col of
// its first cell.

// How much further away a free place must be before turning the ship is
// better, in cells
const TURN_COST = 1;

export function isShipVertical({ cells, isVertical }) {
  if (cells.length > 1) return cells[1] !== cells[0] + 1;
  // One cell: only the picture; a ship moved by hand keeps the way it was
  return isVertical ?? cells[0] % 2 !== 0;
}

export function getShipPlace(ship) {
  const [row, col] = getCoordsFromIndex(ship.cells[0]);
  return {
    size: ship.cells.length,
    row,
    col,
    isVertical: isShipVertical(ship),
  };
}

export function getPlaceCells({ size, row, col, isVertical }) {
  const step = isVertical ? FIELD_WIDTH : 1;
  const first = row * FIELD_WIDTH + col;
  return Array.from({ length: size }, (_, i) => first + i * step);
}

const clamp = (value, max) => Math.min(Math.max(value, 0), max);

// The same place, pushed back inside the field
export function keepInField(place) {
  const { size, row, col, isVertical } = place;
  return {
    ...place,
    row: clamp(row, FIELD_WIDTH - (isVertical ? size : 1)),
    col: clamp(col, FIELD_WIDTH - (isVertical ? 1 : size)),
  };
}

// A quarter turn around the ship's cell number `part`
export function turnPlace(place, part) {
  const { row, col, isVertical } = place;
  return keepInField({
    ...place,
    row: isVertical ? row + part : row - part,
    col: isVertical ? col - part : col + part,
    isVertical: !isVertical,
  });
}

function getEnd({ size, row, col, isVertical }) {
  return {
    row: isVertical ? row + size - 1 : row,
    col: isVertical ? col : col + size - 1,
  };
}

// Ships may not touch, corners included
function isTouching(a, b) {
  const aEnd = getEnd(a);
  const bEnd = getEnd(b);
  return (
    a.row <= bEnd.row + 1 &&
    b.row <= aEnd.row + 1 &&
    a.col <= bEnd.col + 1 &&
    b.col <= aEnd.col + 1
  );
}

// How far a ship goes from one place to another, between the middles
function getDistance(from, to) {
  const fromEnd = getEnd(from);
  const toEnd = getEnd(to);
  const rows = (from.row + fromEnd.row - to.row - toEnd.row) / 2;
  const cols = (from.col + fromEnd.col - to.col - toEnd.col) / 2;
  const turn = from.isVertical === to.isVertical ? 0 : TURN_COST;
  return Math.hypot(rows, cols) + turn;
}

// Free places for a ship, the nearest first
function getFreePlaces(ship, taken) {
  const places = [];
  // Turning a one-cell ship changes nothing
  const turns =
    ship.size > 1 ? [ship.isVertical, !ship.isVertical] : [ship.isVertical];
  turns.forEach((isVertical) => {
    const rows = FIELD_WIDTH - (isVertical ? ship.size - 1 : 0);
    const cols = FIELD_WIDTH - (isVertical ? 0 : ship.size - 1);
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const place = { ...ship, row, col, isVertical };
        if (!taken.some((other) => isTouching(place, other))) {
          places.push({ place, distance: getDistance(ship, place) });
        }
      }
    }
  });
  return places
    .sort((a, b) => a.distance - b.distance)
    .map(({ place }) => place);
}

// Finds a place for every ship of the list. If the last ones do not fit,
// goes back and tries the next place for the ones before them.
function placeAll(ships, taken) {
  if (!ships.length) return [];
  const [ship, ...rest] = ships;
  for (const place of getFreePlaces(ship, taken)) {
    const others = placeAll(rest, [...taken, place]);
    if (others) return [place, ...others];
  }
  return null;
}

// Puts a ship on `place`. The ships that are there or touch it move to the
// nearest free places; the rest stay, unless there is no other way.
// Returns the whole fleet as [{ id, cells, isVertical }], or null.
export function moveShip(shipsStatus, shipId, place) {
  const moved = { ...place, id: shipId };
  const others = Object.values(shipsStatus)
    .filter(({ id }) => id !== shipId)
    .map((ship) => ({ ...getShipPlace(ship), id: ship.id }));

  const toMove = others.filter((other) => isTouching(moved, other));
  const staying = others
    .filter((other) => !isTouching(moved, other))
    .sort((a, b) => getDistance(a, moved) - getDistance(b, moved));

  let newPlaces = null;
  while (!newPlaces) {
    // Long ships first: it is harder to find a place for them
    toMove.sort((a, b) => b.size - a.size);
    newPlaces = placeAll(toMove, [moved, ...staying]);
    if (newPlaces) break;
    if (!staying.length) return null;
    toMove.push(staying.shift());
  }

  const placeById = Object.fromEntries(
    [moved, ...staying, ...newPlaces].map((item) => [item.id, item]),
  );
  return Object.keys(shipsStatus).map((id) => ({
    id,
    cells: getPlaceCells(placeById[id]),
    isVertical: placeById[id].isVertical,
  }));
}
