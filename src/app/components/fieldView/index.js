import cls from 'classnames';

import { ZOOM_FIELD, ZOOM_STATUS } from '@/constants';
import { useFieldKeys } from '@/hooks/useFieldKeys';
import { isPhonePortrait, zoomCoversEnemy } from '@/utils';

import FieldCell from '../fieldCell';
import FieldHeader, { FleetTitle } from '../fieldHeader';
import HitWaveSVG from '../hitWave';

import styles from './styles.module.scss';

function FieldView({
  isPlayer,
  battleField,
  shipsStatus,
  lastHitId,
  started,
  showShips,
  handleClick,
  winner,
  isPlayerTurn,
  online,
  zoom,
  setZoom,
}) {
  // Phone portrait only:
  // - a tap on the own (small) field enlarges it, pinned to the bottom;
  //   a tap on it again puts it back;
  // - the statuses can be enlarged the same way (see Status);
  // - if the enlarged field or statuses cover part of the enemy field
  //   (zoom.covers), the enemy field is darkened and blocked: a tap on it
  //   puts everything back and does not shoot. If not, it stays playable.
  const fieldZoomed = isPlayer && zoom?.target === ZOOM_FIELD;
  const statusZoomed = zoom?.target === ZOOM_STATUS;
  const canShoot = !isPlayer && started && !winner && isPlayerTurn;
  const enemyBlocked = !isPlayer && !!zoom?.covers;

  const { activeIdx, handleKeyDown, handleFocus } = useFieldKeys();

  const handleOwnFieldClick = () => {
    if (!isPhonePortrait()) return;
    if (zoom) {
      setZoom(null);
      return;
    }
    setZoom({ target: ZOOM_FIELD, covers: zoomCoversEnemy() });
  };

  const handleEnemyFieldClickCapture = (e) => {
    if (!zoom?.covers) return;
    setZoom(null);
    // Zoom is only visible in portrait; elsewhere let the shot through
    if (isPhonePortrait()) e.stopPropagation();
  };

  return (
    <div
      className={cls(styles.container, {
        [styles.player]: isPlayer,
        [styles.zoomedContainer]: fieldZoomed,
      })}
    >
      <HitWaveSVG lastHitId={lastHitId} isPlayer={isPlayer} />
      <FieldHeader
        shipsStatus={shipsStatus}
        isPlayer={isPlayer}
        started={started}
        zoomed={statusZoomed}
        setZoom={setZoom}
      />
      <FleetTitle isPlayer={isPlayer} />
      <div
        className={cls(styles.wrapper, {
          [styles.zoomed]: fieldZoomed,
          [styles.dimmed]: isPlayer && statusZoomed,
          [styles.blocked]: enemyBlocked,
          [styles.canShoot]: canShoot,
          // online: a green shadow, the turn is easy to miss there
          [styles.myTurn]: canShoot && online,
        })}
        onClick={isPlayer ? handleOwnFieldClick : undefined}
        onClickCapture={isPlayer ? undefined : handleEnemyFieldClickCapture}
        onKeyDown={isPlayer ? undefined : handleKeyDown}
        onFocus={isPlayer ? undefined : handleFocus}
      >
        {battleField.map((item, idx) => (
          <FieldCell
            idx={idx}
            key={idx}
            item={item}
            isPlayer={isPlayer}
            isActive={idx === activeIdx}
            ship={item.shipId ? shipsStatus[item.shipId] : undefined}
            showShips={showShips}
            handleClick={handleClick}
          />
        ))}
      </div>
    </div>
  );
}

export default FieldView;
