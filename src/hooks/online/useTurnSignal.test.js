// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { MODE_CPU, MODE_ONLINE } from '@/constants';

import { useTurnSignal } from './useTurnSignal';

const battle = (changes) => ({
  mode: MODE_ONLINE,
  started: true,
  winner: null,
  isPlayerTurn: false,
  ...changes,
});

function setup(gameState) {
  const signal = vi.fn();
  const clearSignal = vi.fn();
  const { rerender } = renderHook(useTurnSignal, {
    initialProps: { gameState, signal, clearSignal },
  });
  const update = (state) => rerender({ gameState: state, signal, clearSignal });
  return { signal, clearSignal, update };
}

it('calls the player once per turn, not on every hit', () => {
  const { signal, clearSignal, update } = setup(battle());
  expect(signal).not.toHaveBeenCalled();

  update(battle({ isPlayerTurn: true }));
  update(battle({ isPlayerTurn: true })); // a hit: the same turn goes on
  expect(signal).toHaveBeenCalledExactlyOnceWith('Your turn!', 'turn');

  update(battle());
  expect(clearSignal).toHaveBeenCalledOnce();
});

it('is silent against the computer', () => {
  const { signal } = setup(battle({ mode: MODE_CPU, isPlayerTurn: true }));
  expect(signal).not.toHaveBeenCalled();
});
