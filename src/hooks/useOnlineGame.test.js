// @vitest-environment jsdom
// The online hooks together, with a fake server: what they send and how the
// server's messages change the game.
import { useState } from 'react';

import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ENEMY, MODE_CPU, MODE_ONLINE, PLAYER } from '@/constants';
import { createRandomBoard, getFleetToSend } from '@/online/onlineBoard';
import { initialGameState } from '@/state';

import { useOnlineGame } from './useOnlineGame';

vi.mock('@/audio/soundManager');

let socket;

class FakeWebSocket {
  static OPEN = 1;
  readyState = 0;
  sent = [];

  constructor() {
    socket = this;
  }

  send(text) {
    const message = JSON.parse(text);
    if (message.type === 'ping') {
      setTimeout(() => this.receive({ type: 'pong' }), 50);
    } else this.sent.push(message);
  }

  close() {
    this.readyState = 3;
  }

  // ---------- what the server does ----------
  open() {
    this.readyState = 1;
    this.onopen();
  }

  receive(message) {
    this.onmessage({ data: JSON.stringify(message) });
  }

  drop() {
    this.readyState = 3;
    this.onclose({ code: 1006 });
  }
}

const sent = (type) => socket.sent.filter((msg) => msg.type === type);
const receive = (message) => act(() => socket.receive(message));

function startGame() {
  const view = renderHook(() => {
    const [gameState, setGameState] = useState(() => ({
      ...initialGameState,
      [PLAYER]: createRandomBoard(),
    }));
    const online = useOnlineGame({ gameState, setGameState });
    return { gameState, online };
  });
  act(() => socket.open());
  receive({ type: 'welcome', nick: '', autoNick: 'Sailor 10', roomId: null });
  return view.result;
}

// The match is found and the battle started
function startBattle(yourTurn = true) {
  const game = startGame();
  receive({
    type: 'matchFound',
    roomId: 'room1',
    opponentNick: 'Bob',
    placingTimeoutMs: 60_000,
  });
  const fleet = getFleetToSend(game.current.gameState[PLAYER].shipsStatus);
  const yourShips = fleet.map((cells, i) => ({ id: `ship-${i}`, cells }));
  receive({ type: 'gameStart', yourTurn, yourShips });
  return game;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('WebSocket', FakeWebSocket);
  vi.stubEnv('NEXT_PUBLIC_WS_URL', 'ws://test');
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('connection', () => {
  it('says hello with the same player id after a reconnect', () => {
    const game = startGame();
    const [{ playerId }] = sent('hello');
    act(() => socket.drop());
    expect(game.current.online.offline).toBe(true);

    act(() => vi.advanceTimersByTime(1000));
    act(() => socket.open());

    expect(sent('hello')).toEqual([{ type: 'hello', playerId, nick: '' }]);
    expect(game.current.online.offline).toBe(false);
  });

  it('is not "offline" while a sleeping server wakes up', () => {
    const { result } = renderHook(() =>
      useOnlineGame({ gameState: initialGameState, setGameState: () => {} }),
    );
    act(() => vi.advanceTimersByTime(30_000));
    expect(result.current.offline).toBe(false);
    act(() => vi.advanceTimersByTime(30_000));
    expect(result.current.offline).toBe(true);
  });
});

describe('coming back to the page', () => {
  it('checks the connection at once and drops a dead one', () => {
    const game = startGame();
    const dead = socket;
    dead.send = vi.fn(); // no answer to pings any more
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    expect(dead.send).toHaveBeenCalledWith(JSON.stringify({ type: 'ping' }));
    act(() => vi.advanceTimersByTime(5000));
    expect(game.current.online.connected).toBe(false);
  });
});

describe('messages at the wrong moment', () => {
  const matchFound = {
    type: 'matchFound',
    roomId: 'room1',
    opponentNick: 'Bob',
    placingTimeoutMs: 60_000,
  };

  it('knows the opponent when two messages come before a render', () => {
    const game = startGame();
    act(() => {
      socket.receive(matchFound);
      socket.receive({ type: 'opponentDisconnected', timeoutMs: 60_000 });
    });
    expect(game.current.online.notice).toMatch(/^Bob lost connection/);
  });

  it('ignores the end of a game that was left without a connection', () => {
    const game = startGame();
    receive(matchFound);
    act(() => game.current.online.ready());
    act(() => socket.drop());
    act(() => game.current.online.leave());
    act(() => vi.advanceTimersByTime(1000));
    act(() => socket.open());

    receive({ type: 'roomState', roomId: 'room1', status: 'playing' });
    expect(sent('leave')).toHaveLength(1);
    receive({ type: 'gameOver', youWon: false, reason: 'fled' });
    expect(game.current.gameState.mode).toBe(MODE_CPU);
    expect(game.current.gameState.winner).toBe(null);
    expect(game.current.online.phase).toBe('off');
  });

  it('ignores a friend who came just when we stopped waiting', () => {
    const game = startGame();
    receive({ type: 'roomCreated', roomId: 'room1' });
    act(() => game.current.online.cancelInvite());
    receive(matchFound);
    expect(game.current.online.phase).toBe('off');
    expect(game.current.gameState.mode).toBe(MODE_CPU);
  });

  it('forgets a dead invite link before the next match', () => {
    window.history.replaceState(null, '', '/?room=dead1');
    const game = startGame();
    expect(sent('joinRoom')).toHaveLength(1);
    receive({ type: 'error', code: 'roomNotFound' });
    receive(matchFound);
    expect(game.current.online.invitedBy).toBe(null);
  });
});

describe('placing ships', () => {
  it('sends the current placement by itself when the time is over', () => {
    const game = startGame();
    receive({
      type: 'matchFound',
      roomId: 'room1',
      opponentNick: 'Bob',
      placingTimeoutMs: 60_000,
    });
    expect(game.current.online.phase).toBe('placing');
    expect(game.current.gameState.mode).toBe(MODE_ONLINE);

    act(() => vi.advanceTimersByTime(60_000));

    expect(sent('ready')).toHaveLength(1);
    expect(sent('ready')[0].ships).toHaveLength(10);
    expect(game.current.online.phase).toBe('ready');
  });
});

describe('shots', () => {
  it('waits for the answer before the next shot', () => {
    const game = startBattle();
    act(() => {
      game.current.online.shoot(5);
      game.current.online.shoot(6);
    });
    expect(sent('shoot')).toEqual([{ type: 'shoot', idx: 5 }]);

    receive({
      type: 'shotResult',
      by: 'you',
      idx: 5,
      result: 'hit',
      yourTurn: true,
    });
    act(() => game.current.online.shoot(6));
    expect(sent('shoot')).toHaveLength(2);
    expect(game.current.gameState[ENEMY].battleField[5].targeted).toBe(true);
  });

  it("does not shoot in the opponent's turn or at the same cell", () => {
    const game = startBattle(false);
    act(() => game.current.online.shoot(5));
    expect(sent('shoot')).toHaveLength(0);

    receive({
      type: 'shotResult',
      by: 'opponent',
      idx: 7,
      result: 'miss',
      yourTurn: true,
    });
    expect(game.current.gameState[PLAYER].battleField[7].targeted).toBe(true);
    act(() => game.current.online.shoot(5));
    receive({
      type: 'shotResult',
      by: 'you',
      idx: 5,
      result: 'hit',
      yourTurn: true,
    });
    act(() => game.current.online.shoot(5));
    expect(sent('shoot')).toHaveLength(1);
  });

  it('can shoot again when the connection was lost before the answer', () => {
    const game = startBattle();
    act(() => game.current.online.shoot(5));
    act(() => socket.drop());
    act(() => vi.advanceTimersByTime(1000));
    act(() => socket.open());

    act(() => game.current.online.shoot(5));
    expect(sent('shoot')).toEqual([{ type: 'shoot', idx: 5 }]);
  });
});

describe('messages that go away', () => {
  it('stops waiting for the opponent when the game is over', () => {
    const game = startBattle();
    receive({ type: 'opponentDisconnected', timeoutMs: 60_000 });
    expect(game.current.online.notice).toMatch(/^Bob lost connection/);
    receive({ type: 'gameOver', youWon: true, reason: 'fled' });
    receive({ type: 'opponentLeft', reason: 'timeout' });
    expect(game.current.online.notice).toBe(null);
  });

  it('knows after a reload who is away and who wants a rematch', () => {
    const game = startGame();
    const room = {
      type: 'roomState',
      roomId: 'room1',
      opponentNick: 'Bob',
      shots: [],
      youWon: null,
    };
    receive({ ...room, status: 'playing', opponentConnected: false });
    expect(game.current.online.notice).toMatch(/^Bob lost connection/);
    receive({ ...room, status: 'over', youWon: true, rematchOffered: true });
    expect(game.current.online.notice).toBe(null);
    expect(game.current.online.rematchOffered).toBe(true);
  });

  it('forgets the other tab when this one plays again', () => {
    const game = startGame();
    act(() => socket.onclose({ code: 4000 }));
    expect(game.current.online.notice).toMatch(/another tab/);
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    act(() => socket.open());
    receive({ type: 'welcome', nick: '', autoNick: 'Sailor 10', roomId: null });
    expect(game.current.online.notice).toBe(null);
  });
});

describe('random opponent', () => {
  it('searches again after the connection is back', () => {
    startGame();
    receive({ type: 'queueStatus', waitingNick: null, inQueue: true });
    act(() => socket.drop());
    act(() => vi.advanceTimersByTime(1000));
    act(() => socket.open());
    receive({ type: 'welcome', nick: '', autoNick: 'Sailor 10', roomId: null });
    expect(sent('joinQueue')).toHaveLength(1);
  });
});

describe('the end', () => {
  it('shows the winner and the score, then starts a rematch', () => {
    const game = startBattle();
    receive({
      type: 'gameOver',
      youWon: true,
      reason: 'allSunk',
      score: { you: 1, opponent: 0 },
      opponentShips: null,
    });
    expect(game.current.gameState.winner).toBe(PLAYER);
    expect(game.current.online.score).toEqual({ you: 1, opponent: 0 });

    act(() => game.current.online.rematch());
    expect(sent('rematch')).toHaveLength(1);
    receive({ type: 'rematchStart', placingTimeoutMs: 60_000 });
    expect(game.current.online.phase).toBe('placing');
    expect(game.current.gameState.winner).toBe(null);
  });

  it('surrenders: the usual defeat, a rematch is possible', () => {
    const game = startBattle();
    act(() => game.current.online.surrender());
    expect(sent('surrender')).toHaveLength(1);
    receive({ type: 'gameOver', youWon: false, reason: 'surrendered' });
    expect(game.current.gameState.winner).toBe(ENEMY);
    expect(game.current.online.opponentGone).toBe(false);
  });

  it('goes back to the computer when the opponent leaves the placement', () => {
    const game = startGame();
    receive({
      type: 'matchFound',
      roomId: 'room1',
      opponentNick: 'Bob',
      placingTimeoutMs: 60_000,
    });
    receive({ type: 'opponentLeft', reason: 'left' });
    expect(game.current.gameState.mode).toBe(MODE_CPU);
    expect(game.current.online.notice).toBe('Bob left the game.');
  });

  it('goes back to the computer when the server lost the game', () => {
    const game = startBattle();
    receive({ type: 'welcome', nick: '', autoNick: 'Sailor 10', roomId: null });
    expect(game.current.gameState.mode).toBe(MODE_CPU);
    expect(game.current.online.phase).toBe('off');
  });
});

describe('ships placed before the match', () => {
  const matchFound = {
    type: 'matchFound',
    roomId: 'room1',
    opponentNick: 'Bob',
    placingTimeoutMs: 60_000,
  };
  const fleetOf = (game) =>
    getFleetToSend(game.current.gameState[PLAYER].shipsStatus);

  it('stay in place when the opponent comes or leaves', () => {
    const game = startGame();
    const fleet = fleetOf(game);
    receive(matchFound);
    expect(game.current.gameState.mode).toBe(MODE_ONLINE);
    expect(fleetOf(game)).toEqual(fleet);

    receive({ type: 'opponentLeft', reason: 'left' });
    expect(game.current.gameState.mode).toBe(MODE_CPU);
    expect(fleetOf(game)).toEqual(fleet);
  });

  it('are placed anew for a rematch', () => {
    const game = startBattle();
    const fleet = fleetOf(game);
    receive({ type: 'gameOver', youWon: true, reason: 'surrendered' });
    receive({ type: 'rematchStart', placingTimeoutMs: 60_000 });
    expect(fleetOf(game)).not.toEqual(fleet);
  });
});

describe('page reload while searching for an opponent', () => {
  const status = (inQueue) => ({
    type: 'queueStatus',
    waitingNick: null,
    inQueue,
  });

  it('goes on searching', () => {
    startGame();
    receive(status(true));
    cleanup();
    startGame();
    expect(sent('joinQueue')).toHaveLength(1);
  });

  it('does not search after the search was stopped', () => {
    startGame();
    receive(status(true));
    receive(status(false));
    cleanup();
    startGame();
    expect(sent('joinQueue')).toHaveLength(0);
  });
});
