import { useEffect } from 'react';

import { audioContext } from '@/audio/audioCore.js';
import { initSounds } from '@/audio/soundAssets.js';
import { playSound } from '@/audio/soundManager.js';

import { useLatest } from './useLatest';

export function useAudioUnlock({ inBattle }) {
  const inBattleRef = useLatest(inBattle);

  useEffect(() => {
    let soundsReady = false;

    const unlockAudio = async () => {
      if (!soundsReady) {
        soundsReady = true;
        initSounds();
        // The battle came back after a page reload: no sounds were ready then
        if (inBattleRef.current) playSound('ocean');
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
  }, [inBattleRef]);
}
