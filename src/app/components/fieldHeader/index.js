import { memo } from 'react';

import { ENEMY, PLAYER } from '@/constants';

import Status from '../status';

function FieldHeader({ isPlayer, shipsStatus, started, zoomed, setZoom }) {
  return (
    <Status
      shipsStatus={shipsStatus}
      isPlayer={isPlayer}
      started={started}
      zoomed={zoomed}
      setZoom={setZoom}
    />
  );
}

// "Enemy fleet" / "Player fleet": never changes, so it never re-renders
// on shots (memo); the fleet status above it does
export const FleetTitle = memo(function FleetTitle({ isPlayer }) {
  return <h3>{isPlayer ? `${PLAYER} fleet` : `${ENEMY} fleet`}</h3>;
});

export default memo(FieldHeader);
