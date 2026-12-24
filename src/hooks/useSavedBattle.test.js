// @vitest-environment jsdom
import { StrictMode, useState } from 'react';

import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ENEMY, MODE_ONLINE, PLAYER } from '@/constants';
import { initialGameState } from '@/state';

import { useAutoPlaceShips } from './useAutoPlaceShips';
import { useSavedBattle } from './useSavedBattle';

// Opens the page: both fleets are placed, then the saved battle comes back
function openPage() {
  const view = renderHook(
    () => {
      const [gameState, setGameState] = useState(initialGameState);
      const { placeShips, started, mode } = gameState;
      const common = { placeShips, started, mode, setGameState };
      useAutoPlaceShips({ ...common, isPlayer: true, fieldKey: PLAYER });
      useAutoPlaceShips({ ...common, isPlayer: false, fieldKey: ENEMY });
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
