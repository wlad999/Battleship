import { useEffect, useRef, useState } from 'react';

import cls from 'classnames';

import { playSound } from '@/audio/soundManager';
import { useAudioState } from '@/hooks/useAudioState';
import { isPhone } from '@/utils';

import AudioControlPanel from '../audioControlPanel';
import ContactPanel from '../communication';
import FireDelayPanel from '../fireDelayPanel';
import OnlineMenu from '../onlineMenu';

import styles from './styles.module.scss';

// panelOpen: false | 'settings' | 'online'
function ControlPanel({ onSetGameState, shootDelay, started, online }) {
  const [panelOpen, setPanelOpen] = useState(false);
  const { volume, muted, toggleMute, handleVolumeChange, handleVolumePreview } =
    useAudioState(started);

  const wrapperRef = useRef(null);

  const togglePanel = () => {
    playSound('menuButton-0');
    setPanelOpen((prev) => (prev ? false : 'settings'));
  };

  const openOnline = () => {
    playSound('menuButton-0');
    setPanelOpen('online');
  };

  // "online" button: shown right away, also in the server-rendered page
  // (the panel says "Connecting…" until the server answers); hidden only
  // during an online game. The dot:
  // yellow while we wait (queue or friend link), green when someone waits
  // in the queue, gray when nobody does or there is no connection yet.
  const { phase } = online;
  // Also on the end screen once the room is closed (opponent fled or left)
  const showOnline =
    phase === 'off' ||
    phase === 'hosting' ||
    (phase === 'over' && online.opponentGone);
  const { waitingNick, inQueue } = online.queue;
  let dot = styles.dotGray;
  if (
    inQueue ||
    online.waitingFor ||
    (phase === 'hosting' && online.linkSent)
  ) {
    dot = styles.dotYellow;
  } else if (waitingNick !== null) dot = styles.dotGreen;
  // No connection for sure: red "offline" instead of "online"
  const { offline } = online;
  if (offline) dot = styles.dotRed;
  const label = offline ? 'offline' : 'online';

  // An online game started: its panel closes
  if (panelOpen === 'online' && !showOnline) setPanelOpen(false);

  // Phones: a tap anywhere outside the open panel closes it. That tap does
  // nothing else (no shot, no zoom, no ship is turned).
  useEffect(() => {
    if (!panelOpen) return;

    const swallowClick = (e) => {
      e.stopPropagation();
      e.preventDefault();
    };

    const handlePointerDown = (e) => {
      if (!isPhone() || wrapperRef.current?.contains(e.target)) return;
      e.stopPropagation();
      playSound('menuButton-0');
      setPanelOpen(false);
      document.addEventListener('click', swallowClick, {
        capture: true,
        once: true,
      });
      // Drop the swallow if no click follows (e.g. the tap became a scroll)
      setTimeout(
        () => document.removeEventListener('click', swallowClick, true),
        500,
      );
    };

    document.addEventListener('pointerdown', handlePointerDown, true);
    return () =>
      document.removeEventListener('pointerdown', handlePointerDown, true);
  }, [panelOpen]);

  useEffect(() => {
    if (!panelOpen) return;

    const handleKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      playSound('menuButton-0');
      setPanelOpen(false);
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [panelOpen]);

  return (
    <div
      ref={wrapperRef}
      data-panel
      className={cls(styles.wrapper, { [styles.topBarClosed]: !panelOpen })}
    >
      <div className={cls(styles.topBar, { [styles.mb0]: !panelOpen })}>
        {!panelOpen && showOnline && (
          <button onClick={openOnline} className={styles.onlineButton}>
            {label}
            <span className={cls(styles.dot, dot)} />
          </button>
        )}
        {!panelOpen && (
          <button
            onClick={toggleMute}
            className={styles.muteButton}
            aria-label={muted ? 'Turn sound on' : 'Turn sound off'}
          >
            {muted ? '🔇' : '🔊'}
          </button>
        )}
        {panelOpen === 'online' && (
          <span className={styles.panelTitle}>
            {label.toUpperCase()} <span className={cls(styles.dot, dot)} />
          </span>
        )}

        <button
          onClick={togglePanel}
          className={styles.statusButton}
          aria-label={panelOpen ? 'Close menu' : 'Open menu'}
        >
          <span>{panelOpen ? '✖' : '≡'}</span>
        </button>
      </div>
      {panelOpen === 'online' && (
        <div className={styles.panelBody}>
          <OnlineMenu online={online} />
        </div>
      )}
      <div
        className={cls(styles.panelBody, {
          [styles.hidden]: panelOpen !== 'settings',
        })}
      >
        <AudioControlPanel
          muted={muted}
          volume={volume}
          onToggleMute={toggleMute}
          onVolumeChange={handleVolumeChange}
          onVolumePreview={handleVolumePreview}
        />
        <FireDelayPanel
          onSetGameState={onSetGameState}
          shootDelay={shootDelay}
          started={started}
        />
        <ContactPanel />
      </div>
    </div>
  );
}

export default ControlPanel;
