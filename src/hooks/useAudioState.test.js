// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { setGlobalVolume } from '@/audio/soundManager.js';

import { useAudioState } from './useAudioState';

vi.mock('@/audio/soundManager.js');

beforeEach(() => localStorage.clear());
afterEach(cleanup);

it('turning the sound on after the slider was at 0 can be heard', () => {
  const { result } = renderHook(() => useAudioState(false));
  act(() => result.current.handleVolumeChange({ target: { value: '0' } }));
  expect(result.current.muted).toBe(true);

  act(() => result.current.toggleMute());
  expect(result.current.muted).toBe(false);
  expect(result.current.volume).toBe(0.5);
  expect(setGlobalVolume).toHaveBeenLastCalledWith(0.5);
});
