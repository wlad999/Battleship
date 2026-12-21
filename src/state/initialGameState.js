import { ENEMY, MODE_CPU, PLAYER } from '@/constants';

export const initialGameState = {
  mode: MODE_CPU,
  isPlayerTurn: true,
  winner: null,
  started: false,
  placeShips: null,
  showShips: false,
  [PLAYER]: { battleField: [], shipsStatus: {}, lastHitId: null },
  [ENEMY]: { battleField: [], shipsStatus: {}, lastHitId: null },
  huntingHistory: null,
  nextCpuShoot: null,
  shootDelay: 1400,
};
