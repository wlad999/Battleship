// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import Ship from './index';

afterEach(cleanup);

describe('Ship', () => {
  it('renders nothing for a cell with no ship', () => {
    const { container } = render(<Ship item={{ idx: 0 }} isPlayer />);
    expect(container.firstChild).toBeNull();
  });

  it('renders a ship part image for the player', () => {
    const ship = { id: 's1', cells: [0, 1], isDestroyed: false };
    const { container } = render(
      <Ship item={{ idx: 0, shipId: 's1' }} ship={ship} isPlayer />,
    );
    const img = container.querySelector('img');
    expect(img).not.toBeNull();
    expect(img.getAttribute('alt')).toBe('Ship part');
  });

  it('hides an enemy ship that is still afloat', () => {
    const ship = { id: 's1', cells: [0, 1], isDestroyed: false };
    const { container } = render(
      <Ship item={{ idx: 0, shipId: 's1' }} ship={ship} showShips={false} />,
    );
    expect(container.firstChild).toBeNull();
  });
});
