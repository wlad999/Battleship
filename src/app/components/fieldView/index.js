import cls from 'classnames';

import { PHONE_PORTRAIT_QUERY } from '@/constants';

import FieldCell from '../fieldCell';
import FieldHeader from '../fieldHeader';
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
  zoomed,
  setZoomed,
}) {
  // Phone portrait only: a tap on the own (small) field enlarges it over
  // the enemy field. While it is enlarged, a tap on either field puts it
  // back, and a tap on the enemy field does not shoot.
  const isPhonePortrait = () => window.matchMedia(PHONE_PORTRAIT_QUERY).matches;

  const handleOwnFieldClick = () => {
    if (isPhonePortrait()) setZoomed((prev) => !prev);
  };

  const handleEnemyFieldClickCapture = (e) => {
    if (!zoomed) return;
    setZoomed(false);
    // Zoom is only visible in portrait; elsewhere let the shot through
    if (isPhonePortrait()) e.stopPropagation();
  };

  return (
    <div
      className={cls(styles.container, {
        [styles.player]: isPlayer,
        [styles.zoomedContainer]: isPlayer && zoomed,
      })}
    >
      <HitWaveSVG lastHitId={lastHitId} isPlayer={isPlayer} />
      <FieldHeader
        shipsStatus={shipsStatus}
        isPlayer={isPlayer}
        started={started}
      />
      <div
        className={cls(styles.wrapper, { [styles.zoomed]: isPlayer && zoomed })}
        onClick={isPlayer ? handleOwnFieldClick : undefined}
        onClickCapture={isPlayer ? undefined : handleEnemyFieldClickCapture}
      >
        {battleField.map((item, idx) => (
          <FieldCell
            idx={idx}
            key={idx}
            item={item}
            isPlayer={isPlayer}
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
