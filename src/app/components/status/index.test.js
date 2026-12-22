// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import Status from './index';

afterEach(cleanup);

const shipsStatus = {
  s1: { id: 's1', cells: [0], isDestroyed: false },
  s2: { id: 's2', cells: [2, 3], isDestroyed: true },
};

describe('Status', () => {
  it('renders nothing before the game starts', () => {
    const { container } = render(
      <Status shipsStatus={shipsStatus} isPlayer started={false} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('shows the fleet status once the game has started', () => {
    const { container } = render(
      <Status shipsStatus={shipsStatus} isPlayer started />,
    );
    expect(container.textContent).toContain('Player');
    expect(container.textContent).toContain('fleet status');
  });
});
