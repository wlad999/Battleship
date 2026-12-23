import { useCallback, useState } from 'react';

import { initialProfile } from '@/online/onlineState';
import { saveNick } from '@/online/storage';

// Own name: the nick the server accepted, the automatic one, nick changes
export function useProfile({ send }) {
  const [profile, setProfile] = useState(initialProfile);

  const setNick = useCallback(
    (nick) => {
      setProfile((prev) => ({ ...prev, nickError: null }));
      send({ type: 'setNick', nick });
    },
    [send],
  );

  const clearNickError = useCallback(
    () => setProfile((prev) => ({ ...prev, nickError: null })),
    [],
  );

  const handlers = {
    welcome(msg) {
      saveNick(msg.nick);
      setProfile({ nick: msg.nick, autoNick: msg.autoNick, nickError: null });
    },
    nickRejected() {
      setProfile((prev) => ({ ...prev, nickError: 'Choose another name' }));
    },
  };

  return { profile, setNick, clearNickError, handlers };
}
