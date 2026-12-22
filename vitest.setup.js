// jsdom has no Web Audio API. UI components import the sound module, which
// creates an AudioContext on load, so give jsdom a harmless stub. Tests never
// assert on sound. In the node environment `window` is undefined, so the sound
// module skips this anyway.
if (typeof window !== 'undefined' && !window.AudioContext) {
  window.AudioContext = class {};
}
