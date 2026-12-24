import { ENEMY } from '@/constants';

// phase of the online game:
// off      - not in an online game (playing vs CPU)
// hosting  - link created, waiting for a friend to open it
// placing  - opponent found, placing ships
// ready    - my ships sent, waiting for the opponent
// playing  - battle
// over     - game finished (rematch possible while the opponent is here)
export const initialOnline = {
  phase: 'off',
  roomId: null,
  inviteLink: null,
  opponentNick: null,
  opponentReady: false,
  opponentGone: false,
  // the opponent lost the connection and may come back
  opponentAway: false,
  // the same player opened the game in another tab, that tab plays now
  otherTab: false,
  // wins in this room { you, opponent }, shown on the end screen
  score: null,
  rematchAsked: false,
  rematchOffered: false,
  notice: null,
  // true: the notice hides by itself after NOTICE_HIDE_MS
  noticeTransient: false,
  // countdowns from the server, as ms timestamps
  placingDeadline: null,
  turnDeadline: null,
  lastChance: false,
  // why the last game ended: 'allSunk' | 'fled' | 'surrendered'
  endReason: null,
  // opponent found while a battle vs CPU is running: { opponentNick,
  // deadline } until the player switches or stays (the server decides)
  matchOffer: null,
  // we joined someone busy with the CPU: their nick while they decide
  waitingFor: null,
  // nick of the friend whose invite link we opened
  invitedBy: null,
  // the invite link was copied or shared: from now on we "wait for a friend"
  linkSent: false,
};

// Random-opponent queue, as the server reports it.
// waitingNick: nick of a player waiting in the queue ('' = no nick), or null
export const initialQueue = { waitingNick: null, inQueue: false };

// Own name: nick chosen by the player ('' = none) and the automatic one
// from the server ("Corsair 42"); nickError when the server refused a nick
export const initialProfile = { nick: '', autoNick: '', nickError: null };

// Short info notices ("X is back.") hide after this time
export const NOTICE_HIDE_MS = 5000;

// changes for a notice that hides by itself
export const transientNotice = (text) => ({
  notice: text,
  noticeTransient: true,
});

// The message to show. What is going on now comes first and goes away by
// itself when it is over; then the last notice.
export function noticeToShow({ otherTab, opponentAway, opponentNick, notice }) {
  if (otherTab) return 'The game is open in another tab.';
  if (opponentAway) {
    return `${opponentNick} lost connection. Waiting for them to come back…`;
  }
  return notice;
}

export const deadlineIn = (ms) => Date.now() + ms;

export function getInviteLink(roomId) {
  const { origin, pathname } = window.location;
  return `${origin}${pathname}?room=${roomId}`;
}

// After a page reload: the online state from the server's 'roomState'
export function onlineFromRoomState(msg) {
  let phase = msg.status;
  if (msg.status === 'waiting') phase = 'hosting';
  if (msg.status === 'placing' && msg.youAreReady) phase = 'ready';
  const { timer } = msg;
  return {
    ...initialOnline,
    phase,
    roomId: msg.roomId,
    inviteLink: getInviteLink(msg.roomId),
    opponentNick: msg.opponentNick || ENEMY,
    opponentReady: msg.opponentReady,
    opponentAway:
      !msg.opponentConnected &&
      (msg.status === 'placing' || msg.status === 'playing'),
    rematchAsked: msg.rematchAsked,
    rematchOffered: msg.rematchOffered,
    placingDeadline:
      timer?.kind === 'placing' ? deadlineIn(timer.remainingMs) : null,
    turnDeadline:
      timer && timer.kind !== 'placing' ? deadlineIn(timer.remainingMs) : null,
    lastChance: timer?.kind === 'lastChance',
    score: msg.score || null,
    endReason: msg.endReason || null,
  };
}
