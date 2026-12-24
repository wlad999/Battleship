// Plays real games against a running server with two WebSocket clients.

const test = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const path = require('node:path');
const WebSocket = require('ws');

const PORT = 18080;
const URL = `ws://localhost:${PORT}`;
const FLEET = [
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

let serverProcess;

test.before(async () => {
  serverProcess = spawn(process.execPath, [path.join(__dirname, '..', 'index.js')], {
    env: {
      ...process.env,
      PORT: String(PORT),
      RECONNECT_TIMEOUT_MS: '300',
      INVITE_TIMEOUT_MS: '900',
      CHAT_MIN_INTERVAL_MS: '50',
      PLACEMENT_TIMEOUT_MS: '300',
      PLACEMENT_GRACE_MS: '100',
      TURN_TIMEOUT_MS: '400',
      LAST_CHANCE_MS: '400',
      CONFIRM_TIMEOUT_MS: '400',
      END_IDLE_TIMEOUT_MS: '400',
      // the tests shoot much faster than a person
      MAX_MESSAGES_PER_SECOND: '1000',
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  await new Promise((resolve) => {
    serverProcess.stdout.on('data', (chunk) => {
      if (String(chunk).includes('listening')) resolve();
    });
  });
});

test.after(() => serverProcess.kill());

let nextId = 0;

// A test client that remembers every message and can wait for a type.
async function connect(nick, playerId = `test-player-${process.pid}-${nextId++}`) {
  const ws = new WebSocket(URL);
  const inbox = [];
  const waiters = [];
  ws.on('message', (raw) => {
    const message = JSON.parse(raw);
    const waiter = waiters.find((w) => w.type === message.type);
    if (waiter) {
      waiters.splice(waiters.indexOf(waiter), 1);
      waiter.resolve(message);
    } else {
      inbox.push(message);
    }
  });
  await new Promise((resolve) => ws.on('open', resolve));

  const client = {
    ws,
    playerId,
    send: (message) => ws.send(JSON.stringify(message)),
    next(type) {
      const index = inbox.findIndex((m) => m.type === type);
      if (index !== -1) return Promise.resolve(inbox.splice(index, 1)[0]);
      return new Promise((resolve, reject) => {
        waiters.push({ type, resolve });
        setTimeout(() => reject(new Error(`no "${type}" for ${nick}`)), 2000).unref();
      });
    },
    count: (type) => inbox.filter((m) => m.type === type).length,
    close: () => ws.close(),
  };
  client.send({ type: 'hello', playerId, nick });
  await client.next('welcome');
  return client;
}

async function startGame() {
  const a = await connect('Alice');
  const b = await connect('Bob');
  a.send({ type: 'createRoom' });
  const { roomId } = await a.next('roomCreated');
  b.send({ type: 'joinRoom', roomId });
  assert.strictEqual((await a.next('matchFound')).opponentNick, 'Bob');
  await b.next('matchFound');
  a.send({ type: 'ready', ships: FLEET });
  b.send({ type: 'ready', ships: FLEET });
  const aStart = await a.next('gameStart');
  await b.next('gameStart');
  const [first, second] = aStart.yourTurn ? [a, b] : [b, a];
  return { a, b, first, second, roomId };
}

test('random queue matches two players and shows who is waiting', async () => {
  const a = await connect('Waiter');
  const b = await connect('Joiner');
  a.send({ type: 'joinQueue' });
  let status;
  do status = await b.next('queueStatus');
  while (status.waitingNick !== 'Waiter');

  b.send({ type: 'joinQueue' });
  assert.strictEqual((await a.next('matchFound')).opponentNick, 'Joiner');
  assert.strictEqual((await b.next('matchFound')).opponentNick, 'Waiter');
  a.close();
  b.close();
});

test('full game: server decides shots, turns and the winner', async () => {
  const { first, second, a, b } = await startGame();

  // Shot out of turn is refused.
  second.send({ type: 'shoot', idx: 99 });
  assert.strictEqual((await second.next('error')).code, 'notYourTurn');

  // Miss passes the turn.
  first.send({ type: 'shoot', idx: 99 });
  const miss = await first.next('shotResult');
  assert.deepStrictEqual([miss.result, miss.yourTurn], ['miss', false]);
  const seen = await second.next('shotResult');
  assert.deepStrictEqual([seen.by, seen.yourTurn], ['opponent', true]);

  // The second player sinks the whole fleet; hits keep the turn.
  let last;
  for (const idx of FLEET.flat()) {
    second.send({ type: 'shoot', idx });
    last = await second.next('shotResult');
    await first.next('shotResult');
  }
  assert.strictEqual(last.result, 'sunk');

  const winner = await second.next('gameOver');
  const loser = await first.next('gameOver');
  assert.strictEqual(winner.youWon, true);
  assert.strictEqual(winner.opponentShips, null);
  assert.strictEqual(loser.youWon, false);
  assert.strictEqual(loser.opponentShips.length, 10);
  assert.deepStrictEqual(winner.score, { you: 1, opponent: 0 });
  assert.deepStrictEqual(loser.score, { you: 0, opponent: 1 });

  // Rematch in the same room.
  a.send({ type: 'rematch' });
  await b.next('rematchRequested');
  b.send({ type: 'rematch' });
  await a.next('rematchStart');
  await b.next('rematchStart');
  a.close();
  b.close();
});

test('finished game: the room closes when nobody plays again', async () => {
  const { first, second, a, b } = await startGame();
  first.send({ type: 'shoot', idx: 99 });
  await first.next('shotResult');
  await second.next('shotResult');
  for (const idx of FLEET.flat()) {
    second.send({ type: 'shoot', idx });
    await second.next('shotResult');
    await first.next('shotResult');
  }
  await first.next('gameOver');
  await second.next('gameOver');
  assert.strictEqual((await a.next('opponentLeft')).reason, 'idle');
  assert.strictEqual((await b.next('opponentLeft')).reason, 'idle');
  a.close();
  b.close();
});

test('invalid fleet, third player and chat', async () => {
  const a = await connect('A');
  const b = await connect('B');
  const c = await connect('C');
  a.send({ type: 'createRoom' });
  const { roomId } = await a.next('roomCreated');
  b.send({ type: 'joinRoom', roomId });
  await a.next('matchFound');

  c.send({ type: 'joinRoom', roomId });
  assert.strictEqual((await c.next('error')).code, 'roomFull');

  a.send({ type: 'ready', ships: [[0, 1, 2, 3]] });
  assert.strictEqual((await a.next('error')).code, 'invalidFleet');

  a.send({ type: 'chat', text: `hi ${'x'.repeat(500)}` });
  assert.strictEqual((await a.next('chatRejected')).reason, 'tooLong');
  // a refused message counts for the pause between messages
  a.send({ type: 'chat', text: 'too soon' });
  assert.strictEqual((await a.next('error')).code, 'chatTooFast');
  await new Promise((resolve) => setTimeout(resolve, 60));
  a.send({ type: 'chat', text: '  hi  there 👋 ' });
  const received = await b.next('chat');
  assert.strictEqual(received.from, 'opponent');
  assert.strictEqual(received.nick, 'A');
  assert.strictEqual(received.text, 'hi there 👋');
  a.close();
  b.close();
  c.close();
});

test('reconnect restores the game; no return means the opponent wins', async () => {
  const { first, second } = await startGame();
  first.send({ type: 'shoot', idx: 99 });
  await first.next('shotResult');

  // Reconnect with the same player id.
  first.close();
  await second.next('opponentDisconnected');
  const back = await connect('Again', first.playerId);
  const state = await back.next('roomState');
  assert.strictEqual(state.status, 'playing');
  assert.strictEqual(state.shots.length, 1);
  assert.strictEqual(state.yourShips.length, 10);
  await second.next('opponentReconnected');

  // Leave for good: after the timeout the other player wins.
  back.close();
  await second.next('opponentDisconnected');
  const over = await second.next('gameOver');
  assert.deepStrictEqual([over.youWon, over.reason], [true, 'fled']);
  await second.next('opponentLeft');
  second.close();
});

test('placement timeout: the server places missing fleets and starts', async () => {
  const a = await connect('SlowA');
  const b = await connect('SlowB');
  a.send({ type: 'createRoom' });
  const { roomId } = await a.next('roomCreated');
  b.send({ type: 'joinRoom', roomId });
  const match = await a.next('matchFound');
  assert.strictEqual(match.placingTimeoutMs, 300);

  // Only A sends ships; B sends nothing.
  a.send({ type: 'ready', ships: FLEET });
  const startA = await a.next('gameStart');
  const startB = await b.next('gameStart');
  assert.deepStrictEqual(
    startA.yourShips.map((s) => s.cells),
    FLEET,
  );
  assert.strictEqual(startB.yourShips.length, 10);
  a.close();
  b.close();
});

test('turn timeout: last chance, then the idle player flees', async () => {
  const { first, second } = await startGame();
  assert.strictEqual((await first.next('turnTimer')).kind, 'turn');

  const lastChance = await first.next('turnTimer');
  assert.deepStrictEqual([lastChance.kind, lastChance.yourTurn], ['lastChance', true]);
  const seen = await second.next('turnTimer');
  assert.strictEqual(seen.kind, 'turn');
  assert.strictEqual((await second.next('turnTimer')).yourTurn, false);

  const lost = await first.next('gameOver');
  const won = await second.next('gameOver');
  assert.deepStrictEqual([lost.youWon, lost.reason], [false, 'fled']);
  assert.deepStrictEqual([won.youWon, won.reason], [true, 'fled']);
  await second.next('opponentLeft');

  // The room is gone: no rematch.
  first.send({ type: 'rematch' });
  second.send({ type: 'shoot', idx: 0 });
  assert.strictEqual((await second.next('error')).code, 'notPlaying');
  first.close();
  second.close();
});

test('busy waiting player accepts the match', async () => {
  const a = await connect('Busy');
  a.send({ type: 'joinQueue' });
  a.send({ type: 'setBusy', busy: true });
  const b = await connect('Comer');
  b.send({ type: 'joinQueue' });
  assert.strictEqual((await a.next('matchOffer')).opponentNick, 'Comer');
  assert.strictEqual((await b.next('waitingForConfirm')).opponentNick, 'Busy');
  a.send({ type: 'acceptMatch' });
  await a.next('matchFound');
  await b.next('matchFound');
  a.close();
  b.close();
});

test('declined or unanswered match sends the other player back to the queue', async () => {
  const a = await connect('Busy2');
  a.send({ type: 'joinQueue' });
  a.send({ type: 'setBusy', busy: true });
  const b = await connect('Comer2');
  b.send({ type: 'joinQueue' });
  await a.next('matchOffer');
  // no answer: the confirm time runs out
  await a.next('matchCancelled');
  assert.strictEqual((await b.next('matchDeclined')).opponentNick, 'Busy2');
  let status;
  do status = await b.next('queueStatus');
  while (!status.inQueue);
  a.close();
  b.close();
});

test('one connection cannot act as two players', async () => {
  const a = await connect('One');
  a.send({ type: 'hello', playerId: 'another-player-id', nick: 'Two' });
  assert.strictEqual((await a.next('error')).code, 'badPlayerId');
  a.send({ type: 'ping' });
  await a.next('pong');
  a.close();
});

test('match offer comes again after a reconnect', async () => {
  const a = await connect('Busy4');
  a.send({ type: 'setBusy', busy: true });
  a.send({ type: 'joinQueue' });
  const b = await connect('Comer4');
  b.send({ type: 'joinQueue' });
  await a.next('matchOffer');
  a.close();
  const back = await connect('Busy4', a.playerId);
  const offer = await back.next('matchOffer');
  assert.strictEqual(offer.opponentNick, 'Comer4');
  assert.ok(offer.timeoutMs <= 400);
  back.send({ type: 'acceptMatch' });
  await back.next('matchFound');
  back.close();
  b.close();
});

test('invite link works while its owner is away; then the usual time to return', async () => {
  const host = await connect('Host');
  host.send({ type: 'createRoom' });
  const { roomId } = await host.next('roomCreated');
  host.close();
  // longer than RECONNECT_TIMEOUT_MS, shorter than INVITE_TIMEOUT_MS
  await new Promise((resolve) => setTimeout(resolve, 450));
  const friend = await connect('Friend');
  friend.send({ type: 'joinRoom', roomId });
  assert.strictEqual((await friend.next('matchFound')).opponentNick, 'Host');
  await friend.next('opponentDisconnected');
  const back = await connect('Host', host.playerId);
  assert.strictEqual((await back.next('roomState')).status, 'placing');
  await friend.next('opponentReconnected');
  back.close();
  friend.close();
});

test('broken messages are refused, not counted as server errors', async () => {
  const a = await connect('Al');
  for (const type of ['__proto__', 'valueOf', 'toString', 'constructor']) {
    a.send({ type });
    assert.strictEqual((await a.next('error')).code, 'unknownType', type);
  }
  a.send({ type: 'setNick', nick: { toString: 1 } });
  assert.strictEqual((await a.next('welcome')).nick, '');
  a.close();
});

test('the one who came to a busy player: asking again changes nothing, stopping works', async () => {
  const busy = await connect('Busy5');
  busy.send({ type: 'setBusy', busy: true });
  busy.send({ type: 'joinQueue' });
  const joiner = await connect('Comer5');
  joiner.send({ type: 'joinQueue' });
  await busy.next('matchOffer');
  await joiner.next('waitingForConfirm');

  joiner.send({ type: 'joinQueue' });
  joiner.send({ type: 'ping' });
  await joiner.next('pong');
  joiner.send({ type: 'leaveQueue' });
  await joiner.next('matchCancelled');
  // one offer, and it is over
  await busy.next('matchCancelled');
  busy.send({ type: 'acceptMatch' });
  busy.send({ type: 'ping' });
  await busy.next('pong');
  assert.strictEqual(busy.count('matchOffer'), 0);
  busy.close();
  joiner.close();
});

test('a rematch request is still there after a reconnect', async () => {
  const { first: winner, second: loser } = await startGame();
  for (const idx of FLEET.flat()) {
    winner.send({ type: 'shoot', idx });
    await winner.next('shotResult');
  }
  await winner.next('gameOver');
  loser.close();
  await new Promise((resolve) => setTimeout(resolve, 50));
  winner.send({ type: 'rematch' });
  const back = await connect('Loser', loser.playerId);
  const state = await back.next('roomState');
  assert.strictEqual(state.rematchOffered, true);
  assert.strictEqual(state.rematchAsked, false);
  back.close();
  winner.close();
});

test('surrender: the other player wins, both can play again', async () => {
  const { first: winner, second: loser } = await startGame();
  // not the loser's turn: giving up is possible anyway
  loser.send({ type: 'surrender' });
  const lost = await loser.next('gameOver');
  assert.deepStrictEqual([lost.youWon, lost.reason], [false, 'surrendered']);
  assert.strictEqual(lost.opponentShips.length, 10);
  const won = await winner.next('gameOver');
  assert.deepStrictEqual([won.youWon, won.reason], [true, 'surrendered']);
  assert.deepStrictEqual(won.score, { you: 1, opponent: 0 });

  // the battle is over: nothing more to give up
  loser.send({ type: 'surrender' });
  assert.strictEqual((await loser.next('error')).code, 'notPlaying');

  winner.send({ type: 'rematch' });
  await loser.next('rematchRequested');
  loser.send({ type: 'rematch' });
  await winner.next('rematchStart');
  await loser.next('rematchStart');
  winner.close();
  loser.close();
});
