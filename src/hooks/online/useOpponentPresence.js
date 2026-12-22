import { transientNotice } from '@/online/onlineState';

// The opponent lost the connection, came back, or left the room
export function useOpponentPresence({ updateOnline, backToCpu, endReasonRef }) {
  const handlers = {
    opponentDisconnected(_msg, current) {
      updateOnline({
        notice: `${current.opponentNick} lost connection. Waiting for them to come back…`,
        noticeTransient: false,
      });
    },
    opponentReconnected(_msg, current) {
      updateOnline(transientNotice(`${current.opponentNick} is back.`));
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
