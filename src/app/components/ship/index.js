import Image from 'next/image';

import cls from 'classnames';

import { isShipVertical } from '@/gameLogic';

import styles from './styles.module.scss';

function Ship({ ship, item, isPlayer, showShips, isLifted }) {
  if (!item.shipId || !ship) return null;

  const { isDestroyed, cells } = ship;
  if (!isDestroyed && !isPlayer && !showShips) return null;

  const size = cells.length;
  const shipIdx = cells.indexOf(item.idx);
  if (shipIdx < 0) return null;

  return (
    <div className={cls(styles.ship, { [styles.lifted]: isLifted })}>
      <Image
        src={`/assets/ship-${`${size}-${shipIdx}`}.webp`}
        alt={`Ship part`}
        className={cls(styles.img, {
          [styles.vertical]: isShipVertical(ship),
          [styles.targeted]:
            (item.targeted && isPlayer) || (isDestroyed && !isPlayer),
        })}
        fill
        priority={isPlayer}
      />
    </div>
  );
}

export default Ship;
