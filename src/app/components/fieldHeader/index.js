import { ENEMY, PLAYER } from '@/constants';

import Status from '../status';

function FieldHeader({ isPlayer, shipsStatus, started, zoomed, setZoom }) {
  return (
    <>
      <Status
        shipsStatus={shipsStatus}
        isPlayer={isPlayer}
        started={started}
        zoomed={zoomed}
        setZoom={setZoom}
      />
      <h3>{isPlayer ? `${PLAYER} fleet` : `${ENEMY} fleet`}</h3>
    </>
  );
}

export default FieldHeader;
