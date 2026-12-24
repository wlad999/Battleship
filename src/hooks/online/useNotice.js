import { useCallback, useEffect } from 'react';

import { NOTICE_HIDE_MS } from '@/online/onlineState';

// The notice line of the online panel: info notices hide by themselves
// (the lines under them show again), the others stay until closed
export function useNotice({ online, updateOnline }) {
  useEffect(() => {
    if (!online.notice || !online.noticeTransient) return;
    const timer = setTimeout(
      () => updateOnline({ notice: null, noticeTransient: false }),
      NOTICE_HIDE_MS,
    );
    return () => clearTimeout(timer);
  }, [online.notice, online.noticeTransient, updateOnline]);

  const closeNotice = useCallback(() => {
    updateOnline({ notice: null, opponentAway: false, otherTab: false });
  }, [updateOnline]);

  const handlers = {
    // Connected again: this tab is the one that plays
    welcome() {
      updateOnline({ otherTab: false });
    },
  };

  return { closeNotice, handlers };
}
