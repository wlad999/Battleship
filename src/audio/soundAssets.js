import { audioContext, soundNodes } from './audioCore';
import { soundConfig } from './soundConfig';

// How many files each sound has: shot-0.mp3 … shot-12.mp3 and so on
const soundFiles = {
  shot: 13,
  hit: 5,
  miss: 8,
  destroyed: 5,
  siren: 5,
  sonar: 1,
  turret: 3,
  enemyTargeted: 3,
  ocean: 1,
  victory: 1,
  loss: 1,
  sunk: 2,
  enemyDestroyed: 1,
  start: 1,
  button: 1,
  delayButton: 1,
  muteButton: 1,
  menuButton: 1,
};

function connectSound(key, audio) {
  const source = audioContext.createMediaElementSource(audio);
  const gain = audioContext.createGain();
  gain.gain.value = 0.2;
  source.connect(gain).connect(audioContext.destination);
  soundNodes[key] = { audio, source, gain };
}

function initSound(key, isLong) {
  const path = `/sounds/${key}.mp3`;
  const audio = new Audio();

  audio.addEventListener(
    'error',
    () => {
      console.warn(`Sound failed to load: ${path}`);
      delete soundNodes[key];
    },
    { once: true },
  );

  if (isLong) {
    // Long looped sounds are most of the download: each one is loaded only
    // when it plays for the first time
    audio.preload = 'none';
    connectSound(key, audio);
  } else {
    // Short sounds must play at once, so they are used only when loaded
    audio.preload = 'auto';
    audio.addEventListener('canplaythrough', () => connectSound(key, audio), {
      once: true,
    });
  }
  audio.src = path;
}

export function initSounds() {
  if (!audioContext) return;

  Object.entries(soundFiles).forEach(([name, count]) => {
    const isLong = Boolean(soundConfig[name]?.loop);
    for (let i = 0; i < count; i++) initSound(`${name}-${i}`, isLong);
  });
}
