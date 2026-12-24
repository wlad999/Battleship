import { transientNotice } from '@/online/onlineState';

// The opponent lost the connection, came back, or left the room
export function useOpponentPresence({ updateOnline, backToCpu, endReasonRef }) {
  const handlers = {
    opponentDisconnected() {
      updateOnline({ opponentAway: true });
    },
    opponentReconnected(_msg, current) {
      updateOnline({
        opponentAway: false,
        ...transientNotice(`${current.opponentNick} is back.`),
      });
    },
    opponentLeft(msg, current) {
      if (endReasonRef.current === 'fled') {
        // the end screen already says the opponent fled
        updateOnline({ opponentGone: true });
      } else if (current.phase === 'over') {
        updateOnline({
          opponentGone: true,
          notice:
            msg.reason === 'idle'
              ? 'The room was closed: nobody started a new game.'
              : `${current.opponentNick} left the game.`,
        });
      } else {
        backToCpu(`${current.opponentNick || 'Your friend'} left the game.`);
      }
    },
  };

  return { handlers };
}
