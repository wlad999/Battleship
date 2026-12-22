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
  turn: 1,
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

// One of these ends every battle, so they are loaded in the background
// after the short sounds
const endSounds = ['victory', 'loss'];

function connectSound(key, audio) {
  const source = audioContext.createMediaElementSource(audio);
  const gain = audioContext.createGain();
  gain.gain.value = 0.2;
  source.connect(gain).connect(audioContext.destination);
  soundNodes[key] = { audio, source, gain };
}

// Calls onSettled when a short sound is ready or has failed
function initSound(key, { isLong, isSingle, onSettled }) {
  const path = `/sounds/${key}.mp3`;
  const audio = new Audio();

  audio.addEventListener(
    'error',
    () => {
      console.warn(`Sound failed to load: ${path}`);
      delete soundNodes[key];
      onSettled?.();
    },
    { once: true },
  );

  if (isLong) {
    // Long looped sounds are most of the download: they are not loaded here,
    // but on the first play or in the background (endSounds)
    audio.preload = 'none';
    connectSound(key, audio);
  } else {
    // Short sounds must play at once, so the random choice is only between the
    // loaded ones. A sound with a single file has no choice: it is ready from
    // the first click and plays as soon as it arrives
    audio.preload = 'auto';
    if (isSingle) connectSound(key, audio);
    audio.addEventListener(
      'canplaythrough',
      () => {
        if (!isSingle) connectSound(key, audio);
        onSettled?.();
      },
      { once: true },
    );
  }
  audio.src = path;
}

function loadEndSounds() {
  endSounds.forEach((name) => {
    const audio = soundNodes[`${name}-0`]?.audio;
    // already playing: loaded or on its way
    if (!audio?.paused) return;
    audio.preload = 'auto';
    audio.load();
  });
}

export function initSounds() {
  if (!audioContext) return;

  let shortLeft = 0;
  const onShortSettled = () => {
    shortLeft -= 1;
    if (shortLeft === 0) loadEndSounds();
  };

  Object.entries(soundFiles).forEach(([name, count]) => {
    const isLong = Boolean(soundConfig[name]?.loop);
    for (let i = 0; i < count; i++) {
      if (!isLong) shortLeft += 1;
      initSound(`${name}-${i}`, {
        isLong,
        isSingle: count === 1,
        onSettled: isLong ? undefined : onShortSettled,
      });
    }
  });
}
