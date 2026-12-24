// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MODE_CPU, MODE_ONLINE } from '@/constants';

import { useStartHint } from './useStartHint';

describe('useStartHint', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  const open = (mode = MODE_CPU) =>
    renderHook((props) => useStartHint(props), {
      initialProps: { mode, started: false },
    });
  const wait = (ms) => act(() => vi.advanceTimersByTime(ms));

  it('hides 3 seconds after the last early shot', () => {
    const { result } = open();
    expect(result.current.startHint).toBe(false);
    act(() => result.current.showStartHint());
    wait(2000);
    act(() => result.current.showStartHint());
    wait(2000);
    expect(result.current.startHint).toBe(true);
    wait(1000);
    expect(result.current.startHint).toBe(false);
  });

  it('goes away when the battle starts', () => {
    const { result, rerender } = open();
    act(() => result.current.showStartHint());
    rerender({ mode: MODE_CPU, started: true });
    expect(result.current.startHint).toBe(false);
  });

  it('is not shown online', () => {
    const { result } = open(MODE_ONLINE);
    act(() => result.current.showStartHint());
    expect(result.current.startHint).toBe(false);
  });
});
