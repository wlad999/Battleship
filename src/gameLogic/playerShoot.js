import { playSound } from '@/audio/soundManager.js';
import { ENEMY } from '@/constants';

import { getFieldWithTargetedCell, updateShipStatus } from './shotProcessor.js';

function playerShoot(gameState, idx) {
  playSound('shot');
  const {
    [ENEMY]: { battleField, shipsStatus },
  } = gameState;
  const updatedBattleField = getFieldWithTargetedCell(battleField, idx);
  const shipId = updatedBattleField[idx].shipId;
  const updatedShipsStatus = shipId
    ? updateShipStatus(shipId, updatedBattleField, shipsStatus)
    : { ...shipsStatus };
  if (shipId) {
    if (!updatedShipsStatus[shipId].isDestroyed) {
      playSound('turret');
      playSound('enemyTargeted');
    }
  }
  return {
    ...gameState,
    [ENEMY]: {
      battleField: updatedBattleField,
      shipsStatus: updatedShipsStatus,
      lastHitId: idx,
    },
    isPlayerTurn: !!shipId,
  };
}

export { playerShoot };
