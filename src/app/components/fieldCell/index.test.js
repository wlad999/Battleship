// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ENEMY, PLAYER } from '@/constants';

import FieldCell from './index';

afterEach(cleanup);

describe('FieldCell', () => {
  it('renders a cell with the player id', () => {
    const { container } = render(
      <FieldCell idx={5} item={{ idx: 5 }} isPlayer handleClick={() => {}} />,
    );
    expect(container.querySelector(`#${PLAYER}-5`)).not.toBeNull();
  });

  it('calls handleClick with its index when clicked', () => {
    const handleClick = vi.fn();
    const { container } = render(
      <FieldCell idx={7} item={{ idx: 7 }} handleClick={handleClick} />,
    );
    fireEvent.click(container.querySelector(`#${ENEMY}-7`));
    expect(handleClick).toHaveBeenCalledWith(7);
  });
});
