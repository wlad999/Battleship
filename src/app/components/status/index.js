import { memo } from 'react';

import cls from 'classnames';

import { ENEMY, PLAYER, ZOOM_STATUS } from '@/constants';
import { groupAndSortShips } from '@/gameLogic';
import { isPhonePortrait, zoomCoversEnemy } from '@/utils';

import styles from './styles.module.scss';

function Status({ shipsStatus = {}, isPlayer, started, zoomed, setZoom }) {
  if (!Object.values(shipsStatus).length || !started) {
    return;
  }

  const groupedShips = groupAndSortShips(shipsStatus);

  // Phone portrait only: a tap enlarges both statuses on a panel the size
  // of the enlarged own field (see FieldView for the rules), the next tap
  // puts them back
  const handleClick = () => {
    if (zoomed) setZoom(null);
    else if (isPhonePortrait())
      setZoom({ target: ZOOM_STATUS, covers: zoomCoversEnemy() });
  };

  return (
    <div
      className={cls(styles.status, {
        [styles.playerStatus]: isPlayer,
        [styles.zoomed]: zoomed,
      })}
      onClick={handleClick}
    >
      <p className={styles.title}>
        {isPlayer ? PLAYER : ENEMY}
        <span className={styles.titleSuffix}> fleet status</span>
      </p>
      <div className={styles.statusContainer}>
        {groupedShips.map((group, groupIdx) => (
          <div className={styles.group} key={groupIdx}>
            {group.map((ship) => (
              <div
                className={cls(
                  styles.ship,
                  styles[`ship-${ship.cells.length}`],
                  {
                    [styles.destroyed]: ship.isDestroyed,
                  },
                )}
                key={ship.id}
              >
                {ship.cells.map((cellIdx) => (
                  <div key={cellIdx} className={styles.cell} />
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

// Re-renders only when its fleet changes (a ship sunk), not on every shot
export default memo(Status);
