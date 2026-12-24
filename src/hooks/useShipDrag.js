import { useState } from 'react';

import { FIELD_WIDTH, PLAYER } from '@/constants';
import { getShipPlace, keepInField, moveShip, turnPlace } from '@/gameLogic';
import { createPlayerBoard } from '@/online/onlineBoard';
import { getCoordsFromIndex } from '@/utils';

// The pointer went this far (px): it is a drag, not a tap
const DRAG_START = 6;
// A finger may miss the ship by this part of a cell
const TOUCH_MISS = 0.6;

// Pointer position in cells from the top-left corner of the field
function getPoint(e) {
  const field = e.currentTarget;
  const rect = field.getBoundingClientRect();
  const cellSize = field.clientWidth / FIELD_WIDTH;
  return {
    x: (e.clientX - rect.left - field.clientLeft) / cellSize,
    y: (e.clientY - rect.top - field.clientTop) / cellSize,
  };
}

// The ship under the pointer and which of its cells: { ship, part }
function findShip(shipsStatus, { x, y }, maxMiss) {
  let found = null;
  let foundMiss = Infinity;
  Object.values(shipsStatus).forEach((ship) => {
    ship.cells.forEach((idx, part) => {
      const [row, col] = getCoordsFromIndex(idx);
      const missX = Math.max(col - x, x - col - 1, 0);
      const missY = Math.max(row - y, y - row - 1, 0);
      const miss = Math.hypot(missX, missY);
      if (miss <= maxMiss && miss < foundMiss) {
        found = { ship, part };
        foundMiss = miss;
      }
    });
  });
  return found;
}

// The cells the ship takes if it is let go here
const getTarget = (place) => ({
  ...place,
  row: Math.round(place.row),
  col: Math.round(place.col),
});

// Placing ships by hand before the battle: drag a ship to move it, tap it to
// turn it. The ships in the way move aside (see moveShip).
// Returns the handlers for the field and `drag`, the ship on the move:
// { shipId, place (row and col are fractions), target } or null.
export function useShipDrag({ enabled, shipsStatus, setGameState }) {
  // What the pointer holds: { pointerId, ship, part, startX, startY,
  // startPoint, place }; place is null until it moves
  const [held, setHeld] = useState(null);
  // The battle began or the fleet was replaced: let the ship go
  if (held && (!enabled || shipsStatus[held.ship.id] !== held.ship)) {
    setHeld(null);
  }

  const putShip = (shipId, place) => {
    const ships = moveShip(shipsStatus, shipId, place);
    if (!ships) return;
    setGameState((prev) => ({ ...prev, [PLAYER]: createPlayerBoard(ships) }));
  };

  // Where the pointer has taken the ship, or null while it is still a tap
  const getDragPlace = (e) => {
    const moved = Math.hypot(e.clientX - held.startX, e.clientY - held.startY);
    if (!held.place && moved < DRAG_START) return null;
    const point = getPoint(e);
    const from = getShipPlace(held.ship);
    return keepInField({
      ...from,
      row: from.row + point.y - held.startPoint.y,
      col: from.col + point.x - held.startPoint.x,
    });
  };

  const onPointerDown = (e) => {
    if (held || !e.isPrimary || e.button !== 0) return;
    const point = getPoint(e);
    const maxMiss = e.pointerType === 'mouse' ? 0 : TOUCH_MISS;
    const found = findShip(shipsStatus, point, maxMiss);
    if (!found) return;
    // The drag goes on when the pointer leaves the field
    e.currentTarget.setPointerCapture(e.pointerId);
    setHeld({
      ...found,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startPoint: point,
      place: null,
    });
  };

  const onPointerMove = (e) => {
    if (e.pointerId !== held?.pointerId) return;
    const place = getDragPlace(e);
    if (place) setHeld({ ...held, place });
  };

  const onPointerUp = (e) => {
    if (e.pointerId !== held?.pointerId) return;
    setHeld(null);
    const { ship, part } = held;
    const place = getDragPlace(e);
    if (place) putShip(ship.id, getTarget(place));
    else if (ship.cells.length > 1) {
      putShip(ship.id, turnPlace(getShipPlace(ship), part));
    }
  };

  const onPointerCancel = (e) => {
    if (e.pointerId === held?.pointerId) setHeld(null);
  };

  return {
    handlers: enabled
      ? { onPointerDown, onPointerMove, onPointerUp, onPointerCancel }
      : null,
    drag: held?.place
      ? {
          shipId: held.ship.id,
          place: held.place,
          target: getTarget(held.place),
        }
      : null,
  };
}
