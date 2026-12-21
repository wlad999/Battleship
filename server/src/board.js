// Fleet validation and shots on one player's board. No network code here.

// Must match shipsConfig in src/constants/index.js of the game.
const FLEET = [
  { size: 4, count: 1 },
  { size: 3, count: 2 },
  { size: 2, count: 3 },
  { size: 1, count: 4 },
];
const FIELD_WIDTH = 10;
const FIELD_SIZE = FIELD_WIDTH * FIELD_WIDTH;

const row = (idx) => Math.floor(idx / FIELD_WIDTH);
const col = (idx) => idx % FIELD_WIDTH;

function isCellIndex(value) {
  return Number.isInteger(value) && value >= 0 && value < FIELD_SIZE;
}

// A ship is a straight line of neighbouring cells, horizontal or vertical.
function isStraightLine(cells) {
  const sorted = [...cells].sort((a, b) => a - b);
  if (sorted.length === 1) return true;

  const sameRow = sorted.every((idx) => row(idx) === row(sorted[0]));
  const step = sameRow ? 1 : FIELD_WIDTH;
  if (!sameRow && !sorted.every((idx) => col(idx) === col(sorted[0]))) {
    return false;
  }
  return sorted.every((idx, i) => i === 0 || idx - sorted[i - 1] === step);
}

function neighbours(idx) {
  const result = [];
  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      const r = row(idx) + dr;
      const c = col(idx) + dc;
      if ((dr || dc) && r >= 0 && r < FIELD_WIDTH && c >= 0 && c < FIELD_WIDTH) {
        result.push(r * FIELD_WIDTH + c);
      }
    }
  }
  return result;
}

// ships: array of arrays of cell indexes, e.g. [[0, 1, 2, 3], [20], ...].
// Returns true only for a full, legal fleet: right sizes and counts,
// straight ships, no overlaps and no ships touching (diagonals included).
function isValidFleet(ships) {
  if (!Array.isArray(ships)) return false;
  if (!ships.every((cells) => Array.isArray(cells) && cells.every(isCellIndex))) {
    return false;
  }

  const expectedSizes = FLEET.flatMap(({ size, count }) => Array(count).fill(size));
  const actualSizes = ships.map((cells) => cells.length);
  const sortDesc = (list) => [...list].sort((a, b) => b - a).join();
  if (sortDesc(expectedSizes) !== sortDesc(actualSizes)) return false;

  const owner = new Map(); // cell index -> ship number
  for (const [shipNum, cells] of ships.entries()) {
    if (new Set(cells).size !== cells.length || !isStraightLine(cells)) return false;
    for (const idx of cells) {
      if (owner.has(idx)) return false;
      owner.set(idx, shipNum);
    }
  }

  for (const [idx, shipNum] of owner) {
    const touchesOther = neighbours(idx).some(
      (n) => owner.has(n) && owner.get(n) !== shipNum,
    );
    if (touchesOther) return false;
  }
  return true;
}

// Builds a board from a fleet that already passed isValidFleet.
// Ship ids follow the game's "<size>-<n>" format.
function createBoard(ships) {
  const countBySize = {};
  const boardShips = ships.map((cells) => {
    countBySize[cells.length] = (countBySize[cells.length] || 0) + 1;
    return {
      id: `${cells.length}-${countBySize[cells.length]}`,
      cells: [...cells],
      hits: new Set(),
    };
  });

  const shipByCell = new Map();
  for (const ship of boardShips) {
    for (const idx of ship.cells) shipByCell.set(idx, ship);
  }

  return { ships: boardShips, shipByCell, shots: new Set() };
}

// Returns null if the cell is not a valid target (out of range or shot before),
// otherwise { result: 'miss' | 'hit' | 'sunk', shipId?, shipCells? }.
// A plain hit does not say which ship was hit: that would tell the shooter
// the ship's size before it is sunk.
function shoot(board, idx) {
  if (!isCellIndex(idx) || board.shots.has(idx)) return null;
  board.shots.add(idx);

  const ship = board.shipByCell.get(idx);
  if (!ship) return { result: 'miss' };

  ship.hits.add(idx);
  if (ship.hits.size < ship.cells.length) return { result: 'hit' };
  return { result: 'sunk', shipId: ship.id, shipCells: ship.cells };
}

function isFleetDestroyed(board) {
  return board.ships.every((ship) => ship.hits.size === ship.cells.length);
}

// Ships in the form the client sends them, for the end-of-game reveal.
function fleetOf(board) {
  return board.ships.map((ship) => ({ id: ship.id, cells: ship.cells }));
}

// Random legal fleet, for a player who did not place ships in time.
function randomFleet() {
  for (;;) {
    const taken = new Set(); // ship cells and the cells around them
    const ships = [];
    let failed = false;

    for (const { size, count } of FLEET) {
      for (let n = 0; n < count && !failed; n += 1) {
        let placed = false;
        for (let attempt = 0; attempt < 200 && !placed; attempt += 1) {
          const horizontal = Math.random() < 0.5;
          const r = Math.floor(Math.random() * (horizontal ? FIELD_WIDTH : FIELD_WIDTH - size + 1));
          const c = Math.floor(Math.random() * (horizontal ? FIELD_WIDTH - size + 1 : FIELD_WIDTH));
          const cells = Array.from({ length: size }, (_, i) =>
            horizontal ? r * FIELD_WIDTH + c + i : (r + i) * FIELD_WIDTH + c,
          );
          if (cells.some((idx) => taken.has(idx))) continue;
          for (const idx of cells) {
            taken.add(idx);
            for (const near of neighbours(idx)) taken.add(near);
          }
          ships.push(cells);
          placed = true;
        }
        if (!placed) failed = true;
      }
    }
    if (!failed) return ships;
  }
}

module.exports = {
  isValidFleet,
  createBoard,
  shoot,
  isFleetDestroyed,
  fleetOf,
  randomFleet,
};
