import cls from 'classnames';

import { getPlaceCells } from '@/gameLogic';

import Ship from '../ship';

import styles from './styles.module.scss';

const toStyle = ({ row, col }) => ({
  left: `${col * 10}%`,
  top: `${row * 10}%`,
});

// The ship under the pointer while it is moved (useShipDrag), and the cells
// it will take
function DraggedShip({ place, target }) {
  const { size, isVertical } = place;
  // Any legal cells do: only the look of the parts depends on them
  const cells = getPlaceCells({ size, row: 0, col: 0, isVertical });
  const ship = { cells, isVertical };
  const turned = { [styles.vertical]: isVertical };

  return (
    <>
      <div className={cls(styles.target, turned)} style={toStyle(target)}>
        {cells.map((idx) => (
          <div key={idx} className={styles.targetCell} />
        ))}
      </div>
      <div className={cls(styles.dragged, turned)} style={toStyle(place)}>
        {cells.map((idx) => (
          <div key={idx} className={styles.part}>
            <Ship ship={ship} item={{ idx, shipId: 'dragged' }} isPlayer />
          </div>
        ))}
      </div>
    </>
  );
}

export default DraggedShip;
