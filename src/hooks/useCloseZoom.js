import { useEffect } from 'react';

import { PLAYER, ZOOM_FIELD } from '@/constants';

// Phone portrait: a tap outside the enlarged own field puts it back.
// Buttons and the menu keep it open (e.g. "change placement"), and so does
// the enemy field while it can be shot at.
export function useCloseZoom({ zoom, setZoom, started }) {
  const active = zoom?.target === ZOOM_FIELD;
  const canShoot = started && !zoom?.covers;

  useEffect(() => {
    if (!active) return;

    const handleClick = ({ target }) => {
      const ownField = document.getElementById(`${PLAYER}-0`)?.parentElement;
      if (ownField?.contains(target)) return;
      if (target.closest('button, input, [data-panel]')) return;
      if (canShoot && target.closest('[role="button"]')) return;
      setZoom(null);
    };

    document.addEventListener('click', handleClick);
    return () => document.removeEventListener('click', handleClick);
  }, [active, canShoot, setZoom]);
}
