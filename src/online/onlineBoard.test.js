import { describe, expect, it } from 'vitest';

import {
  ENEMY,
  HIDDEN_SHIP_ID,
  MODE_ONLINE,
  PLAYER,
  shipsConfig,
} from '@/constants';

import {
  applyShotToEnemy,
  createHiddenEnemy,
  createPlayerBoard,
  restoreOnlineGame,
  revealEnemyFleet,
} from './onlineBoard';

const totalShips = shipsConfig.reduce((sum, { count }) => sum + count, 0);

describe('createHiddenEnemy', () => {
  it('has the full fleet as placeholders and an empty, untargeted field', () => {
    const enemy = createHiddenEnemy();

    expect(enemy.battleField).toHaveLength(100);
    expect(enemy.battleField.every((cell) => !cell.targeted)).toBe(true);
    expect(Object.keys(enemy.shipsStatus)).toHaveLength(totalShips);
    // sizes match the config, but the cells are hidden placeholders (negative)
    const sizes = Object.values(enemy.shipsStatus)
      .map((ship) => ship.cells.length)
      .sort((a, b) => b - a);
    expect(sizes).toEqual([4, 3, 3, 2, 2, 2, 1, 1, 1, 1]);
    expect(enemy.shipsStatus['4-1'].cells.every((c) => c < 0)).toBe(true);
  });
});

describe('createPlayerBoard', () => {
  it('puts the given ships on the field', () => {
    const board = createPlayerBoard([{ id: '2-1', cells: [0, 1] }]);
    expect(board.battleField[0].shipId).toBe('2-1');
    expect(board.battleField[1].shipId).toBe('2-1');
    expect(board.shipsStatus['2-1'].isDestroyed).toBe(false);
  });
});

describe('applyShotToEnemy', () => {
  it('shows a hit without revealing the ship', () => {
    const out = applyShotToEnemy(createHiddenEnemy(), {
      idx: 5,
      result: 'hit',
    });
    expect(out.battleField[5].targeted).toBe(true);
    expect(out.battleField[5].shipId).toBe(HIDDEN_SHIP_ID);
    expect(out.lastHitId).toBe(5);
  });

  it('reveals the whole ship when it is sunk', () => {
    const out = applyShotToEnemy(createHiddenEnemy(), {
      idx: 6,
      result: 'sunk',
      shipId: '2-1',
      shipCells: [5, 6],
    });
    expect(out.battleField[5].shipId).toBe('2-1');
    expect(out.battleField[6].shipId).toBe('2-1');
    expect(out.shipsStatus['2-1'].isDestroyed).toBe(true);
  });
});

describe('restoreOnlineGame', () => {
  const prev = {
    mode: MODE_ONLINE,
    [PLAYER]: { battleField: [], shipsStatus: {}, lastHitId: null },
    [ENEMY]: { battleField: [], shipsStatus: {}, lastHitId: null },
  };

  it('rebuilds a running game with my ships and replays the shots', () => {
    const room = {
      status: 'playing',
      yourShips: [{ id: '1-1', cells: [0] }],
      yourTurn: true,
      youWon: null,
      shots: [{ by: 'you', idx: 5, result: 'miss' }],
    };
    const out = restoreOnlineGame(prev, room);

    expect(out.started).toBe(true);
    expect(out.isPlayerTurn).toBe(true);
    expect(out.winner).toBeNull();
    expect(out[PLAYER].battleField[0].shipId).toBe('1-1');
    expect(out[ENEMY].battleField[5].targeted).toBe(true);
  });

  it('marks the game over and the winner when the room is finished', () => {
    const room = {
      status: 'over',
      yourShips: null,
      yourTurn: false,
      youWon: true,
      shots: [],
    };
    const out = restoreOnlineGame(prev, room);
    expect(out.started).toBe(true);
    expect(out.winner).toBe(PLAYER);
  });
});

describe('revealEnemyFleet', () => {
  it('shows every enemy ship and keeps the hits', () => {
    let enemy = createHiddenEnemy();
    enemy = applyShotToEnemy(enemy, { idx: 0, result: 'hit' });
    const revealed = revealEnemyFleet(enemy, [{ id: '2-1', cells: [0, 1] }]);

    expect(revealed.battleField[0].shipId).toBe('2-1');
    expect(revealed.battleField[1].shipId).toBe('2-1');
    // cell 0 was already hit, cell 1 was not, so the ship is not fully destroyed
    expect(revealed.shipsStatus['2-1'].isDestroyed).toBe(false);
  });
});
