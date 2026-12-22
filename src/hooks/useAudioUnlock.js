import { useEffect } from 'react';

import { audioContext } from '@/audio/audioCore.js';
import { initSounds } from '@/audio/soundAssets.js';

export function useAudioUnlock() {
  useEffect(() => {
    let soundsReady = false;

    const unlockAudio = async () => {
      if (!soundsReady) {
        soundsReady = true;
        initSounds();
      }

      try {
        if (audioContext.state === 'suspended') {
          await audioContext.resume();
        }
        window.removeEventListener('click', unlockAudio, true);
      } catch (err) {
        console.warn('Audio unlock failed:', err);
      }
    };

    // Capture phase: runs before the clicked button, so the very first click
    // ("start a battle") already has its sounds
    window.addEventListener('click', unlockAudio, true);
    return () => window.removeEventListener('click', unlockAudio, true);
  }, []);
}
