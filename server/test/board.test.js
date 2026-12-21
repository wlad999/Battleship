const test = require('node:test');
const assert = require('node:assert');
const { isValidFleet, createBoard, shoot, isFleetDestroyed } = require('../src/board');

// A legal fleet: ships in separate rows with empty rows between them.
const VALID_FLEET = [
  [0, 1, 2, 3],
  [20, 21, 22],
  [25, 26, 27],
  [40, 41],
  [44, 45],
  [48, 49],
  [60],
  [62],
  [64],
  [66],
];

test('accepts a legal fleet', () => {
  assert.strictEqual(isValidFleet(VALID_FLEET), true);
});

test('rejects wrong ship sizes or counts', () => {
  assert.strictEqual(isValidFleet(VALID_FLEET.slice(1)), false);
  const twoFours = [[0, 1, 2, 3], ...VALID_FLEET.slice(0, 9)];
  assert.strictEqual(isValidFleet(twoFours), false);
});

test('rejects touching ships, including diagonals', () => {
  const touching = VALID_FLEET.map((ship) => [...ship]);
  touching[6] = [14]; // diagonal to cell 3 of the 4-cell ship
  assert.strictEqual(isValidFleet(touching), false);
});

test('rejects bent ships and ships wrapping to the next row', () => {
  const bent = VALID_FLEET.map((ship) => [...ship]);
  bent[1] = [20, 21, 31];
  assert.strictEqual(isValidFleet(bent), false);

  const wrapping = VALID_FLEET.map((ship) => [...ship]);
  wrapping[5] = [69, 70];
  wrapping[9] = [86];
  assert.strictEqual(isValidFleet(wrapping), false);
});

test('rejects garbage input', () => {
  assert.strictEqual(isValidFleet(null), false);
  assert.strictEqual(isValidFleet('ships'), false);
  assert.strictEqual(isValidFleet([[100]]), false);
});

test('shoot reports miss, hit and sunk; repeated shots are refused', () => {
  const board = createBoard(VALID_FLEET);
  assert.deepStrictEqual(shoot(board, 99), { result: 'miss' });
  assert.strictEqual(shoot(board, 99), null);
  assert.deepStrictEqual(shoot(board, 40), { result: 'hit' });
  assert.deepStrictEqual(shoot(board, 41), {
    result: 'sunk',
    shipId: '2-1',
    shipCells: [40, 41],
  });
});

test('fleet is destroyed only when every cell is hit', () => {
  const board = createBoard(VALID_FLEET);
  const cells = VALID_FLEET.flat();
  for (const idx of cells.slice(0, -1)) shoot(board, idx);
  assert.strictEqual(isFleetDestroyed(board), false);
  shoot(board, cells.at(-1));
  assert.strictEqual(isFleetDestroyed(board), true);
});
