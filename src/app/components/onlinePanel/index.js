import cls from 'classnames';

import { MODE_ONLINE } from '@/constants';
import { useCountdown } from '@/hooks/useCountdown';

import styles from './styles.module.scss';

// Message box: opponent-found prompts, opponent, waiting messages and notices
// of the online game, and the hint to start the battle first.
// Desktop: its own row between the buttons and the fields (the row is always
// there, so the page does not jump);
// during a battle above the enemy field, so it never covers the cells.
// Phones: over the top of the enemy field (at its bottom on the end screen,
// where the result text is at the top).
function OnlinePanel({
  online,
  mode,
  started,
  isPlayerTurn,
  winner,
  startHint,
}) {
  const {
    phase,
    available,
    connected,
    opponentNick,
    opponentReady,
    opponentGone,
    rematchAsked,
    rematchOffered,
    notice,
    lastChance,
    matchOffer,
  } = online;
  const isOnline = mode === MODE_ONLINE;
  const placingSeconds = useCountdown(online.placingDeadline);
  const turnSeconds = useCountdown(online.turnDeadline);
  const offerSeconds = useCountdown(matchOffer?.deadline);

  const lines = [];
  if (matchOffer) {
    lines.push(
      `Opponent found: ${matchOffer.opponentNick}! Switch to the online game? ${offerSeconds}s`,
    );
  } else if (online.waitingFor) {
    lines.push(
      `Opponent found: ${online.waitingFor}. Waiting for them to accept…`,
    );
  }
  if (phase !== 'off' && !connected) lines.push('Connecting to the server…');
  if (phase === 'placing') {
    lines.push(
      opponentReady
        ? `${opponentNick} is ready. Start the battle!`
        : `${online.invitedBy ? `${online.invitedBy} invited you` : `Opponent: ${opponentNick}`}. Place your ships and start.`,
    );
    if (placingSeconds !== null) {
      lines.push(`The battle starts by itself in ${placingSeconds}s`);
    }
  }
  if (phase === 'playing' && lastChance) {
    lines.push(
      isPlayerTurn
        ? `Don't be a coward, Captain! Last chance: ${turnSeconds}`
        : `${opponentNick} hesitates… ${turnSeconds}`,
    );
  }
  if (phase === 'ready') lines.push(`Waiting for ${opponentNick}…`);
  if (phase === 'over' && !opponentGone) {
    if (rematchAsked) lines.push(`Waiting for ${opponentNick}…`);
    else if (rematchOffered) lines.push(`${opponentNick} wants to play again!`);
  }
  // A running battle can't be left from here (closing the page works);
  // after the opponent left, the end screen has "To battle!" instead
  const canLeave = isOnline && phase !== 'playing' && !opponentGone;
  const hasContent = lines.length || canLeave || notice || startHint;
  if (!available && !hasContent) return null;
  // Phones: the last-chance timer alone sits in the enemy label row,
  // so it never covers the field cells
  const inLabelRow = phase === 'playing' && lines.length === 1 && !notice;

  return (
    <div
      className={cls(styles.slot, {
        [styles.endScreen]: winner,
        [styles.labelRow]: inLabelRow,
        [styles.battle]: started && !winner,
      })}
    >
      {hasContent && (
        <div className={styles.panel}>
          {lines.map((line) => (
            <p className={styles.text} key={line}>
              {line}
            </p>
          ))}
          {matchOffer && (
            <div className={styles.row}>
              <button className={styles.button} onClick={online.acceptMatch}>
                switch
              </button>
              <button className={styles.button} onClick={online.declineMatch}>
                stay
              </button>
            </div>
          )}
          {canLeave && (
            <button className={styles.button} onClick={online.leave}>
              leave the game
            </button>
          )}
          {startHint && (
            <p className={styles.notice}>Press “start a battle” first</p>
          )}
          {notice && (
            <p className={styles.notice}>
              {notice}
              <button
                className={styles.close}
                onClick={online.closeNotice}
                aria-label="Close message"
              >
                ✖
              </button>
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export default OnlinePanel;
