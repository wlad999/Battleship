import { useCallback, useEffect, useState } from 'react';

import { MODE_CPU } from '@/constants';

const HINT_MS = 3000;

// A click on the enemy field before the battle: tell the player to start it
// first. The hint hides by itself, or when the battle starts.
export function useStartHint({ mode, started }) {
  // Counts the early shots, so each one shows the hint for the full time
  const [earlyShots, setEarlyShots] = useState(0);

  useEffect(() => {
    if (!earlyShots) return;
    const timer = setTimeout(() => setEarlyShots(0), HINT_MS);
    return () => clearTimeout(timer);
  }, [earlyShots]);

  const showStartHint = useCallback(() => setEarlyShots((n) => n + 1), []);

  // Online the panel already says "Place your ships and start"
  const isVisible = earlyShots > 0 && !started && mode === MODE_CPU;
  return { startHint: isVisible, showStartHint };
}
