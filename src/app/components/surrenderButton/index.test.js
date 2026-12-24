// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import SurrenderButton from './index';

vi.mock('@/audio/soundManager');

describe('SurrenderButton', () => {
  const onSurrender = vi.fn();
  const click = (detail = 1) =>
    fireEvent.click(screen.getByRole('button'), { detail });

  beforeEach(() => {
    vi.useFakeTimers();
    onSurrender.mockClear();
    render(<SurrenderButton onSurrender={onSurrender} />);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('asks first and gives up on the second click', () => {
    click();
    expect(screen.getByRole('button').textContent).toBe('sure?');
    expect(onSurrender).not.toHaveBeenCalled();
    click();
    expect(onSurrender).toHaveBeenCalledTimes(1);
  });

  it('does not take a double click as an answer', () => {
    click(1);
    click(2);
    expect(onSurrender).not.toHaveBeenCalled();
  });

  it('forgets the question after a while', () => {
    click();
    act(() => vi.advanceTimersByTime(3000));
    expect(screen.getByRole('button').textContent).toBe('surrender');
    click();
    expect(onSurrender).not.toHaveBeenCalled();
  });
});
