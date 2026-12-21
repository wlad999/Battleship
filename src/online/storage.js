// Player id and nickname live in the browser (localStorage); the server
// keeps nothing between visits.

const PLAYER_ID_KEY = 'playerId';
const NICK_KEY = 'nick';

function createId() {
  // crypto.randomUUID works only on https and localhost;
  // getRandomValues also works on http://192.168.x.x (phone in dev)
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function getPlayerId() {
  let id = localStorage.getItem(PLAYER_ID_KEY);
  if (!id) {
    id = createId();
    localStorage.setItem(PLAYER_ID_KEY, id);
  }
  return id;
}

export function getNick() {
  return localStorage.getItem(NICK_KEY) || '';
}

export function saveNick(nick) {
  localStorage.setItem(NICK_KEY, nick);
}
