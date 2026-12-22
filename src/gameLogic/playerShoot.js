import { playSound } from '@/audio/soundManager.js';
import { ENEMY } from '@/constants';

import { getFieldWithTargetedCell, updateShipStatus } from './shotProcessor.js';

// Sounds of the player's own shot (vs CPU or online).
// result: 'miss' | 'hit' | 'sunk'
function playPlayerShotSounds(result) {
  playSound('shot');
  if (result === 'hit') {
    playSound('turret');
    playSound('enemyTargeted');
  }
}

// The player's shot at the CPU's fleet. Pure: no sounds.
// changes: what the shot changes in gameState
function playerShoot(gameState, idx) {
  const {
    [ENEMY]: { battleField, shipsStatus },
  } = gameState;
  const updatedBattleField = getFieldWithTargetedCell(battleField, idx);
  const shipId = updatedBattleField[idx].shipId;
  const updatedShipsStatus = shipId
    ? updateShipStatus(shipId, updatedBattleField, shipsStatus)
    : shipsStatus;
  let result = 'miss';
  if (shipId) result = updatedShipsStatus[shipId].isDestroyed ? 'sunk' : 'hit';
  return {
    result,
    changes: {
      [ENEMY]: {
        battleField: updatedBattleField,
        shipsStatus: updatedShipsStatus,
        lastHitId: idx,
      },
      isPlayerTurn: !!shipId,
    },
  };
}

export { playerShoot, playPlayerShotSounds };
