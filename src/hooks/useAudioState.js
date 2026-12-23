import { useCallback, useEffect, useState } from 'react';

import { playSound, setGlobalVolume } from '@/audio/soundManager.js';

const DEFAULT_VOLUME = 0.5;

export function useAudioState(started) {
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const savedVolume =
        parseFloat(localStorage.getItem('volume')) || DEFAULT_VOLUME;
      const savedMuted = localStorage.getItem('muted') === 'true';

      setVolume(savedVolume);
      setMuted(savedMuted);
      setGlobalVolume(savedMuted ? 0 : savedVolume);
    }
  }, [started]);

  // Stable handlers: the settings panel (memo) does not re-render on shots
  const handleVolumeChange = useCallback((e) => {
    const vol = parseFloat(e.target.value);
    if (!isFinite(vol)) return;
    setVolume(vol);
    setMuted(vol === 0);
    setGlobalVolume(vol);

    localStorage.setItem('volume', vol.toString());
    localStorage.setItem('muted', vol === 0 ? 'true' : 'false');
  }, []);

  const handleVolumePreview = useCallback((e) => {
    const vol = parseFloat(e.target.value);
    if (!isFinite(vol)) return;
    setGlobalVolume(vol);
  }, []);

  const toggleMute = useCallback(() => {
    playSound('muteButton-0');
    const newMuted = !muted;
    // The slider was moved to 0: sound on needs a volume that can be heard
    const newVolume = volume || DEFAULT_VOLUME;
    setMuted(newMuted);
    setVolume(newVolume);
    setGlobalVolume(newMuted ? 0 : newVolume);
    localStorage.setItem('muted', newMuted.toString());
  }, [muted, volume]);

  return {
    volume,
    muted,
    toggleMute,
    handleVolumeChange,
    handleVolumePreview,
  };
}
