// sessionStorage: every tab has its own data, and closing the tab clears it.
// It can be blocked in the browser: then nothing is saved, the game works.
export function readSession(key) {
  try {
    return JSON.parse(sessionStorage.getItem(key));
  } catch {
    return null;
  }
}

// null removes the key
export function writeSession(key, value) {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(value));
  } catch {}
}
