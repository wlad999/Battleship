import { useCallback, useEffect, useState } from 'react';

import { playSound } from '@/audio/soundManager';

// Calls the player (opponent found, your turn): a sound and, if the player
// looks at another tab, a blinking tab title (attention, shown by
// useTabSignal) until they come back
export function useSignal() {
  const [attention, setAttention] = useState(null);

  const signal = useCallback((title, sound) => {
    playSound(sound);
    if (document.visibilityState !== 'visible' || !document.hasFocus()) {
      setAttention(title);
    }
  }, []);

  const clearSignal = useCallback(() => setAttention(null), []);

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

  return { attention, signal, clearSignal };
}
