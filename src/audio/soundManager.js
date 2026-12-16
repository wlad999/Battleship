import { audioContext, soundNodes } from './audioCore';
import { soundConfig } from './soundConfig';
import { getRandomSoundKey } from './soundUtils';

const activeSounds = new Map();
// soundKey -> timeout id of a pending pause after a fade-out
const fadeTimers = new Map();
let globalVolume = 1;

function cancelFade(soundKey) {
  clearTimeout(fadeTimers.get(soundKey));
  fadeTimers.delete(soundKey);
  const node = soundNodes[soundKey];
  if (node && audioContext) {
    node.gain.gain.cancelScheduledValues(audioContext.currentTime);
  }
}

function setGain(gain, value) {
  // set via automation so it is not ignored after a scheduled ramp
  if (audioContext) {
    gain.gain.setValueAtTime(value, audioContext.currentTime);
  } else {
    gain.gain.value = value;
  }
}

function stopNow(audio) {
  audio.pause();
  audio.currentTime = 0;
}

const SoundManager = {
  playSound(key, customConfig = {}) {
    const soundKey = getRandomSoundKey(soundNodes, key);
    const node = soundNodes[soundKey];
    if (!node) return;

    const { audio, gain } = node;

    const baseConfig = soundConfig[key] || {};
    const currentConfig = { ...baseConfig, ...customConfig };
    const { volume = 0.2, loop = false, skipIfPlaying = false } = currentConfig;

    const current = activeSounds.get(soundKey);
    const isFading = fadeTimers.has(soundKey);
    // a sound that is fading out counts as stopped
    if (skipIfPlaying && current && !current.paused && !isFading) return;

    cancelFade(soundKey);
    if (current && !current.paused) {
      current.pause();
    }

    setGain(gain, volume * globalVolume);
    audio.loop = loop;
    audio.currentTime = 0;
    audio.play().catch(() => {});

    activeSounds.set(soundKey, audio);
  },

  // fadeMs > 0: fade the volume to 0, then pause
  stopSound(key, fadeMs = 0) {
    for (const [k, audio] of activeSounds.entries()) {
      if (!k.startsWith(key) || audio.paused) continue;

      const node = soundNodes[k];
      if (!fadeMs || !node || !audioContext) {
        cancelFade(k);
        stopNow(audio);
        continue;
      }

      if (fadeTimers.has(k)) continue; // already fading

      const { gain } = node;
      const now = audioContext.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(0, now + fadeMs / 1000);

      const timer = setTimeout(() => {
        fadeTimers.delete(k);
        stopNow(audio);
      }, fadeMs);
      fadeTimers.set(k, timer);
    }
  },

  stopAllSound() {
    for (const [key, audio] of activeSounds.entries()) {
      try {
        cancelFade(key);
        audio.loop = false;
        stopNow(audio);
      } catch (_) {}
    }
  },

  isSoundPlaying(key) {
    const audio = activeSounds.get(key);
    return audio && !audio.paused;
  },

  setGlobalVolume(volume) {
    globalVolume = Math.max(0, Math.min(1, volume));
    for (const [key, _] of activeSounds.entries()) {
      if (fadeTimers.has(key)) continue; // do not interrupt a fade-out
      const config = soundConfig[key.replace(/-\d+$/, '')] || {};
      const node = soundNodes[key];
      if (!node) continue;

      const { gain } = node;
      const finalVolume = (config?.volume || 0.2) * globalVolume;
      setGain(gain, finalVolume);
    }
  },
};

export const {
  playSound,
  stopSound,
  stopAllSound,
  isSoundPlaying,
  setGlobalVolume,
} = SoundManager;
