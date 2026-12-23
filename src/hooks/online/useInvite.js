import { useCallback, useRef } from 'react';

import { playSound, stopAllSound } from '@/audio/soundManager';
import { getInviteLink, initialOnline } from '@/online/onlineState';

const ERROR_NOTICES = {
  roomNotFound: 'This game was not found. Ask your friend for a new link.',
  roomFull: 'This game is already full.',
  alreadyInGame: 'Finish or leave your current game first.',
};

// Play with a friend: create a room and its link, copy or share the link,
// stop waiting; and join a friend's room when the page opens with ?room=
export function useInvite({
  send,
  leaveRoom,
  onlineRef,
  setOnline,
  updateOnline,
  backToCpu,
}) {
  // We opened a friend's invite link (the placing line says who invited us)
  const invitedRef = useRef(false);

  // Read once by the battle when the match starts
  const takeInvited = useCallback(() => {
    const invited = invitedRef.current;
    invitedRef.current = false;
    return invited;
  }, []);

  // Sound of this button is played by the online menu
  const playWithFriend = useCallback(() => {
    // From the end screen of a closed room: back to a game vs CPU first,
    // like "To battle!" (the end screen belongs to the old room)
    if (onlineRef.current.phase === 'over') {
      stopAllSound();
      playSound('ocean');
      backToCpu();
    }
    send({ type: 'createRoom' });
  }, [send, backToCpu, onlineRef]);

  // Stop waiting for a friend; a game vs CPU in progress goes on
  const cancelInvite = useCallback(() => {
    leaveRoom();
    setOnline(initialOnline);
  }, [leaveRoom, setOnline]);

  // Resolves true when the link is in the clipboard
  const copyLink = useCallback(
    () =>
      navigator.clipboard
        ?.writeText(onlineRef.current.inviteLink)
        .then(() => {
          updateOnline({ linkSent: true });
          return true;
        })
        .catch(() => false) ?? Promise.resolve(false),
    [updateOnline, onlineRef],
  );

  // Phones (and some browsers): the system share sheet (messengers etc.)
  const canShare = typeof navigator !== 'undefined' && Boolean(navigator.share);
  const shareLink = useCallback(() => {
    navigator
      .share?.({
        text: 'Join me for a sea battle! ⚓',
        url: onlineRef.current.inviteLink,
      })
      .then(() => updateOnline({ linkSent: true }))
      .catch(() => {});
  }, [updateOnline, onlineRef]);

  const handlers = {
    welcome(msg, current) {
      // The server lost our room (restart) or never had it
      if (!msg.roomId && current.phase === 'hosting') {
        setOnline({
          ...initialOnline,
          notice: 'The link expired. Create a new one.',
        });
      }
      const roomId = new URLSearchParams(window.location.search).get('room');
      if (roomId) {
        window.history.replaceState(null, '', window.location.pathname);
        if (roomId !== msg.roomId) {
          invitedRef.current = true;
          send({ type: 'joinRoom', roomId });
        }
      }
    },
    roomCreated(msg) {
      updateOnline({
        ...initialOnline,
        phase: 'hosting',
        roomId: msg.roomId,
        inviteLink: getInviteLink(msg.roomId),
      });
    },
    error(msg) {
      if (ERROR_NOTICES[msg.code]) {
        invitedRef.current = false;
        updateOnline({ notice: ERROR_NOTICES[msg.code] });
      }
    },
  };

  return {
    playWithFriend,
    cancelInvite,
    copyLink,
    shareLink,
    canShare,
    takeInvited,
    handlers,
  };
}
