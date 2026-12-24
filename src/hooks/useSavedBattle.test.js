// @vitest-environment jsdom
import { StrictMode, useState } from 'react';

import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ENEMY, MODE_ONLINE, PLAYER } from '@/constants';
import { initialGameState } from '@/state';

import { useAutoPlaceShips } from './useAutoPlaceShips';
import { useSavedBattle } from './useSavedBattle';
import { useSavedFleet } from './useSavedFleet';

// Opens the page: both fleets are placed, then the saved fleet or battle
// comes back
function openPage() {
  const view = renderHook(
    () => {
      const [gameState, setGameState] = useState(initialGameState);
      const isEmpty = (side) => !gameState[side].battleField.length;
      useAutoPlaceShips({
        fieldKey: PLAYER,
        isEmpty: isEmpty(PLAYER),
        setGameState,
      });
      useAutoPlaceShips({
        fieldKey: ENEMY,
        isEmpty: isEmpty(ENEMY),
        setGameState,
      });
      useSavedFleet({ gameState, setGameState });
      useSavedBattle({ gameState, setGameState });
      return { gameState, setGameState };
    },
    { wrapper: StrictMode },
  );
  return {
    state: () => view.result.current.gameState,
    change: (changes) =>
      act(() =>
        view.result.current.setGameState((prev) => ({ ...prev, ...changes })),
      ),
    close: view.unmount,
  };
}

describe('useSavedBattle', () => {
  beforeEach(() => sessionStorage.clear());
  afterEach(cleanup);

  it('continues the battle after a reload', () => {
    const page = openPage();
    page.change({ started: true, isPlayerTurn: false, nextCpuShoot: 2 });
    const before = page.state();
    page.close();
    expect(openPage().state()).toEqual(before);
  });

  it('forgets a finished battle', () => {
    const page = openPage();
    page.change({ started: true });
    page.change({ winner: ENEMY });
    page.close();
    expect(openPage().state().started).toBe(false);
  });

  it('does not bring back a battle that was left for an online game', () => {
    const page = openPage();
    page.change({ started: true });
    page.change({ mode: MODE_ONLINE });
    page.close();
    expect(openPage().state().started).toBe(false);
  });

  it('starts a new game when the saved battle is broken', () => {
    sessionStorage.setItem('cpuBattle', '{"started":true}');
    const { started, [PLAYER]: player } = openPage().state();
    expect(started).toBe(false);
    expect(player.battleField).toHaveLength(100);
  });
});

describe('useSavedFleet', () => {
  beforeEach(() => sessionStorage.clear());
  afterEach(cleanup);

  it('keeps the ships where they were placed after a reload', () => {
    const page = openPage();
    const before = page.state()[PLAYER];
    page.close();
    expect(openPage().state()[PLAYER].battleField).toEqual(
      before.battleField.map(({ idx, targeted, shipId }) =>
        shipId ? { idx, targeted, shipId } : { idx, targeted },
      ),
    );
  });

  it('forgets the fleet once the battle has started', () => {
    const page = openPage();
    page.change({ started: true });
    expect(sessionStorage.getItem('fleet')).toBeNull();
  });
});
