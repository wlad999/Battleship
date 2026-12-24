import { memo, useCallback } from 'react';

import cls from 'classnames';

import { ENEMY, PLAYER } from '@/constants';
import { getCoordsFromIndex } from '@/utils';

import CellEvents from '../cellEvents';
import Ship from '../ship';

import styles from './styles.module.scss';

// "Row 3, column 5: miss", read aloud by screen readers
function getLabel(idx, item, ship) {
  const [row, col] = getCoordsFromIndex(idx);
  let state = 'not shot yet';
  if (ship?.isDestroyed) state = 'sunk ship';
  else if (item.targeted) state = item.shipId ? 'hit' : 'miss';
  return `Row ${row + 1}, column ${col + 1}: ${state}`;
}

function FieldCell({
  idx,
  item,
  isPlayer,
  isActive,
  ship,
  showShips,
  handleClick,
  isLifted = false,
}) {
  const onClick = useCallback(() => handleClick(idx), [handleClick, idx]);

  // Only the enemy field takes shots (keyboard: useFieldKeys)
  const shootable = isPlayer
    ? null
    : {
        role: 'button',
        tabIndex: isActive ? 0 : -1,
        'aria-label': getLabel(idx, item, ship),
      };

  return (
    <div
      {...shootable}
      id={`${isPlayer ? PLAYER : ENEMY}-${idx}`}
      onClick={onClick}
      className={cls(styles.cell, {
        [styles.enemyField]: !isPlayer,
        [styles.shipCell]: isPlayer && item.shipId,
        [styles.free]: !isPlayer && !item.targeted,
      })}
    >
      <CellEvents item={item} ship={ship} />
      <Ship
        ship={ship}
        item={item}
        isPlayer={isPlayer}
        showShips={showShips}
        isLifted={isLifted}
      />
    </div>
  );
}

export default memo(FieldCell);
