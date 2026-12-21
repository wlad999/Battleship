import { playSound, stopSound } from '@/audio/soundManager.js';
import { PLAYER } from '@/constants';
import { cloneArrayShallow } from '@/utils';

import { getFieldWithShipBuffer } from './shipPlacement.js';

// mark cell as targeted
function getFieldWithTargetedCell(field, cellIndex) {
  const updatedField = cloneArrayShallow(field);
  updatedField[cellIndex] = { ...updatedField[cellIndex], targeted: true };
  return updatedField;
}

// check if all ship cells are hit
function isShipDestroyed(ship, field) {
  return ship.cells.every((idx) => field[idx].targeted);
}

// update ship status after hit. The same object comes back while the ship
// is still afloat, so the fleet status and ship cells don't re-render.
function updateShipStatus(shipId, newArray, shipsStatus) {
  const isDestroyed = isShipDestroyed(shipsStatus[shipId], newArray);
  if (isDestroyed === shipsStatus[shipId].isDestroyed) return shipsStatus;
  return {
    ...shipsStatus,
    [shipId]: { ...shipsStatus[shipId], isDestroyed },
  };
}

// Shot at a fleet whose ships are known (the player's own fleet).
// Pure: no sounds. result: 'miss' | 'hit' | 'sunk'
function applyShotToFleet(field, shipsStatus, idx) {
  let battleField = getFieldWithTargetedCell(field, idx);
  const shipId = battleField[idx].shipId;
  if (!shipId) return { battleField, shipsStatus, result: 'miss' };

  const newShipsStatus = updateShipStatus(shipId, battleField, shipsStatus);
  const ship = newShipsStatus[shipId];
  if (!ship.isDestroyed) {
    return { battleField, shipsStatus: newShipsStatus, result: 'hit' };
  }

  // cells around a sunk ship: the CPU never shoots there
  battleField = getFieldWithShipBuffer(battleField, ship.cells, true);
  return {
    battleField,
    shipsStatus: newShipsStatus,
    result: 'sunk',
    shipSize: ship.cells.length,
  };
}

// Sounds of a shot at the player's fleet (CPU or online opponent)
function playIncomingShotSounds(result, shipSize) {
  if (result === 'hit') {
    // restart the alarm on every hit: fade out the current siren, start a new one
    stopSound('siren', 300);
    playSound('siren', { skipIfPlaying: false });
    playSound('hit');
  } else if (result === 'sunk') {
    shipSize === 1 && playSound('sonar');
    stopSound('siren', 1000);
    playSound('destroyed');
    playSound('sunk');
  } else {
    playSound('miss');
  }
}

// process shot result and update game state
function processShotResult({
  idx,
  newArray,
  shipsStatus,
  huntingHistory,
  nextCpuShoot,
  availableCells,
}) {
  const {
    battleField,
    shipsStatus: newShipsStatus,
    result,
    shipSize,
  } = applyShotToFleet(newArray, shipsStatus, idx);
  playIncomingShotSounds(result, shipSize);

  let newHuntingHistory = huntingHistory;
  if (result === 'hit') {
    newHuntingHistory = huntingHistory
      ? {
          ...huntingHistory,
          targetedShipParts: [...huntingHistory.targetedShipParts, idx],
          availableCells,
        }
      : { targetedShipParts: [idx], availableCells };
  } else if (result === 'sunk') {
    newHuntingHistory = null;
  }

  const isHit = result !== 'miss';
  return {
    [PLAYER]: {
      battleField,
      shipsStatus: newShipsStatus,
      lastHitId: idx,
    },
    huntingHistory: newHuntingHistory,
    nextCpuShoot: isHit ? nextCpuShoot + 1 : 0,
    isPlayerTurn: !isHit,
  };
}
export {
  getFieldWithTargetedCell,
  isShipDestroyed,
  updateShipStatus,
  applyShotToFleet,
  playIncomingShotSounds,
  processShotResult,
};
