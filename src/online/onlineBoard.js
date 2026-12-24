// Pure helpers that turn server messages into gameState boards.
// No sounds and no network here.
import {
  ENEMY,
  HIDDEN_SHIP_ID,
  MODE_ONLINE,
  PLAYER,
  shipsConfig,
} from '@/constants';
import {
  applyShotToFleet,
  getFieldWithTargetedCell,
  placeShipsOnField,
} from '@/gameLogic';
import { initialGameState } from '@/state';
import { generateEmptyArray } from '@/utils';

// Enemy board at the start of an online game: no ships are known.
// The fleet status still needs ships of the right sizes, so it gets
// placeholders with the server's ids ("<size>-<n>", n from 1). Their cells
// are fake negative numbers: only the count (ship size) is used.
export function createHiddenEnemy() {
  const shipsStatus = {};
  let fakeCell = -1;
  shipsConfig.forEach(({ size, count }) => {
    for (let n = 1; n <= count; n++) {
      const id = `${size}-${n}`;
      const cells = Array.from({ length: size }, () => fakeCell--);
      shipsStatus[id] = { id, cells, isDestroyed: false };
    }
  });
  return { battleField: generateEmptyArray(), shipsStatus, lastHitId: null };
}

// Own board built from a list of ships: the ones the server plays with, or
// the ones moved by hand (isVertical: see isShipVertical)
export function createPlayerBoard(ships) {
  const battleField = generateEmptyArray();
  const shipsStatus = {};
  ships.forEach(({ id, cells, isVertical }) => {
    cells.forEach((idx) => {
      battleField[idx] = { ...battleField[idx], shipId: id };
    });
    shipsStatus[id] = { id, cells, isVertical, isDestroyed: false };
  });
  return { battleField, shipsStatus, lastHitId: null };
}

// One-cell ships look the same after the battle starts as they did when
// they were placed: the server does not know which way they are drawn
export function keepShipsLook(ships, shipsStatus) {
  const before = Object.values(shipsStatus);
  return ships.map((ship) => ({
    ...ship,
    isVertical: before.find(
      ({ cells }) => cells.length === 1 && cells[0] === ship.cells[0],
    )?.isVertical,
  }));
}

// Own fleet in the form the server expects: array of cell arrays
export function getFleetToSend(shipsStatus) {
  return Object.values(shipsStatus).map((ship) => ship.cells);
}

// Result of my shot on the enemy board
export function applyShotToEnemy(enemy, { idx, result, shipId, shipCells }) {
  const battleField = getFieldWithTargetedCell(enemy.battleField, idx);
  let { shipsStatus } = enemy;

  if (result === 'hit') {
    // a hit ship part: drawn as a hit, the ship itself is still unknown
    battleField[idx] = { ...battleField[idx], shipId: HIDDEN_SHIP_ID };
  }
  if (result === 'sunk') {
    shipCells.forEach((cell) => {
      battleField[cell] = { ...battleField[cell], shipId };
    });
    shipsStatus = {
      ...shipsStatus,
      [shipId]: { id: shipId, cells: shipCells, isDestroyed: true },
    };
  }
  return { battleField, shipsStatus, lastHitId: idx };
}

// Opponent's shot at my fleet
export function applyShotToPlayer(player, idx) {
  const { battleField, shipsStatus } = applyShotToFleet(
    player.battleField,
    player.shipsStatus,
    idx,
  );
  return { battleField, shipsStatus, lastHitId: idx };
}

// The whole enemy fleet, sent by the server to the loser at the end.
// Shown with the existing "Show all ships" button.
export function revealEnemyFleet(enemy, ships) {
  const battleField = [...enemy.battleField];
  const shipsStatus = {};
  ships.forEach(({ id, cells }) => {
    cells.forEach((idx) => {
      battleField[idx] = { ...battleField[idx], shipId: id };
    });
    const isDestroyed = cells.every((idx) => battleField[idx].targeted);
    shipsStatus[id] = { id, cells, isDestroyed };
  });
  return { ...enemy, battleField, shipsStatus };
}

// Random fleet as a board (placement is random, so call it outside of
// state updaters)
export function createRandomBoard() {
  const { shipsStatus, filledField } = placeShipsOnField();
  return { battleField: filledField, shipsStatus, lastHitId: null };
}

// Own fleet for the next game: the ships stay where the player put them.
// After an online battle a random one: the opponent has seen the old places.
export function createNextBoard({ mode, started, [PLAYER]: player }) {
  const ships = Object.values(player.shipsStatus);
  if (!ships.length || (mode === MODE_ONLINE && started)) {
    return createRandomBoard();
  }
  return createPlayerBoard(ships);
}

// Fresh online game (new match or rematch): the enemy fleet is hidden, nobody shoots until the server says so.
export function createOnlineSetup(prev, playerBoard) {
  return {
    ...initialGameState,
    mode: MODE_ONLINE,
    isPlayerTurn: false,
    shootDelay: prev.shootDelay,
    [PLAYER]: playerBoard,
    [ENEMY]: createHiddenEnemy(),
  };
}

// Back to a fresh game vs CPU
export function createCpuSetup(prev, playerBoard, enemyBoard) {
  return {
    ...initialGameState,
    shootDelay: prev.shootDelay,
    [PLAYER]: playerBoard,
    [ENEMY]: enemyBoard,
  };
}

// Rebuild the game after a page reload or a reconnect from the server's room
// picture. newBoard: own ships while they are not on the server yet.
export function restoreOnlineGame(prev, room, newBoard) {
  let player = room.yourShips ? createPlayerBoard(room.yourShips) : newBoard;
  let enemy = createHiddenEnemy();

  room.shots.forEach((shot) => {
    if (shot.by === 'you') enemy = applyShotToEnemy(enemy, shot);
    else player = applyShotToPlayer(player, shot.idx);
  });
  if (room.opponentShips) enemy = revealEnemyFleet(enemy, room.opponentShips);

  let winner = null;
  if (room.youWon !== null) winner = room.youWon ? PLAYER : ENEMY;

  return {
    ...prev,
    mode: MODE_ONLINE,
    started: room.status === 'playing' || room.status === 'over',
    winner,
    isPlayerTurn: room.yourTurn,
    showShips: false,
    [PLAYER]: player,
    [ENEMY]: enemy,
  };
}
