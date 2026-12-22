import { useCallback, useEffect, useState } from 'react';

import { playSound } from '@/audio/soundManager';

// Opponent found: horn sound (no file yet: plays nothing until a 'horn'
// sound is added to soundAssets) and, if the player looks at another tab,
// a blinking tab title (attention, shown by useTabSignal) until they come back
export function useMatchSignal() {
  const [attention, setAttention] = useState(null);

  const signalMatch = useCallback((title) => {
    playSound('horn');
    if (document.visibilityState !== 'visible' || !document.hasFocus()) {
      setAttention(title);
    }
  }, []);

  // The tab is looked at again: stop blinking
  useEffect(() => {
    if (!attention) return;
    const stop = () => {
      if (document.visibilityState === 'visible') setAttention(null);
    };
    window.addEventListener('focus', stop);
    document.addEventListener('visibilitychange', stop);
    return () => {
      window.removeEventListener('focus', stop);
      document.removeEventListener('visibilitychange', stop);
    };
  }, [attention]);

  return { attention, signalMatch };
}
