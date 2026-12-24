import { useCallback, useEffect, useRef, useState } from 'react';

import {
  createCpuSetup,
  createNextBoard,
  createRandomBoard,
} from '@/online/onlineBoard';
import { initialOnline, noticeToShow } from '@/online/onlineState';

import { useInvite } from './online/useInvite';
import { useNotice } from './online/useNotice';
import { useOnlineBattle } from './online/useOnlineBattle';
import { useOpponentPresence } from './online/useOpponentPresence';
import { useProfile } from './online/useProfile';
import { useQueue } from './online/useQueue';
import { useServerConnection } from './online/useServerConnection';
import { useShipPlacement } from './online/useShipPlacement';
import { useSignal } from './online/useSignal';
import { useTurnSignal } from './online/useTurnSignal';
import { useLatest } from './useLatest';

// Messages about the room we play in. They can still come right after we
// left it, and must not touch the game vs CPU
const ROOM_MESSAGES = new Set([
  'opponentReady',
  'gameStart',
  'turnTimer',
  'shotResult',
  'gameOver',
  'rematchRequested',
  'rematchStart',
  'opponentDisconnected',
  'opponentReconnected',
  'opponentLeft',
]);

// Online game. Puts the parts together (each part: its own server
// messages and its own buttons) and keeps the state they share:
// `online` (phase of the game, opponent, notice...).
export function useOnlineGame({ gameState, setGameState }) {
  const [online, setOnlineState] = useState(initialOnline);
  // Latest value for callbacks and socket handlers. Set at once, not on the
  // next render: server messages can come faster than React renders
  const onlineRef = useRef(online);
  const setOnline = useCallback((next) => {
    onlineRef.current =
      typeof next === 'function' ? next(onlineRef.current) : next;
    setOnlineState(onlineRef.current);
  }, []);

  // A notice set without noticeTransient stays until closed
  const updateOnline = useCallback(
    (changes) => {
      const sticky =
        'notice' in changes && !('noticeTransient' in changes)
          ? { noticeTransient: false }
          : null;
      setOnline((prev) => ({ ...prev, ...changes, ...sticky }));
    },
    [setOnline],
  );

  const stateRef = useLatest(gameState);
  const backToCpu = useCallback(
    (notice = null) => {
      const playerBoard = createNextBoard(stateRef.current);
      const enemyBoard = createRandomBoard();
      setGameState((prev) => createCpuSetup(prev, playerBoard, enemyBoard));
      setOnline({ ...initialOnline, notice });
    },
    [setGameState, setOnline, stateRef],
  );

  // Server messages go to the parts' handlers (set below, every render)
  const handleMessageRef = useRef(null);
  const handleCloseRef = useRef(null);
  const { send, connected, offline, available } = useServerConnection({
    onMessage: (msg) => handleMessageRef.current?.(msg),
    onClose: (info) => handleCloseRef.current?.(info),
  });

  // Leave the room and remember it: messages about it may still come, and
  // without a connection the server keeps us there until the reconnect (see
  // roomState)
  const leftRoomRef = useRef(null);
  const leaveRoom = useCallback(() => {
    leftRoomRef.current = onlineRef.current.roomId;
    send({ type: 'leave' });
  }, [send]);

  const { attention, signal, clearSignal } = useSignal();
  const signalMatch = useCallback((title) => signal(title, 'sonar'), [signal]);
  useTurnSignal({ gameState, signal, clearSignal });
  const notice = useNotice({ online, updateOnline });
  const profile = useProfile({ send });
  const invite = useInvite({
    send,
    leaveRoom,
    onlineRef,
    setOnline,
    updateOnline,
    backToCpu,
  });
  const queue = useQueue({
    send,
    connected,
    gameState,
    setOnline,
    updateOnline,
    signalMatch,
  });
  const battle = useOnlineBattle({
    send,
    leaveRoom,
    leftRoomRef,
    gameState,
    setGameState,
    setOnline,
    updateOnline,
    backToCpu,
  });
  const placement = useShipPlacement({
    send,
    online,
    gameState,
    setGameState,
    setOnline,
    updateOnline,
    signalMatch,
    takeInvited: invite.takeInvited,
    resetBattle: battle.resetBattle,
    leftRoomRef,
  });
  const presence = useOpponentPresence({
    updateOnline,
    backToCpu,
    endReasonRef: battle.endReasonRef,
  });

  // In this order when several parts handle the same message
  const parts = [notice, profile, battle, placement, invite, queue, presence];
  useEffect(() => {
    handleMessageRef.current = (msg) => {
      const current = onlineRef.current;
      if (current.phase === 'off' && ROOM_MESSAGES.has(msg.type)) return;
      parts.forEach((part) => part.handlers[msg.type]?.(msg, current));
    };
    handleCloseRef.current = ({ openedElsewhere }) => {
      queue.resetQueue({ openedElsewhere });
      battle.resetShot();
      if (openedElsewhere) {
        updateOnline({ otherTab: true });
      }
    };
  });

  return {
    ...online,
    notice: noticeToShow(online),
    available,
    connected,
    offline,
    queue: queue.queue,
    profile: profile.profile,
    attention,
    canShare: invite.canShare,
    shareLink: invite.shareLink,
    setNick: profile.setNick,
    clearNickError: profile.clearNickError,
    playWithFriend: invite.playWithFriend,
    joinQueue: queue.joinQueue,
    leaveQueue: queue.leaveQueue,
    acceptMatch: queue.acceptMatch,
    declineMatch: queue.declineMatch,
    ready: placement.ready,
    shoot: battle.shoot,
    surrender: battle.surrender,
    rematch: battle.rematch,
    leave: battle.leave,
    cancelInvite: invite.cancelInvite,
    copyLink: invite.copyLink,
    closeNotice: notice.closeNotice,
  };
}
