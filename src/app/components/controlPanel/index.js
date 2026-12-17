import { useEffect, useRef, useState } from 'react';

import cls from 'classnames';

import { playSound } from '@/audio/soundManager';
import { useAudioState } from '@/hooks/useAudioState';
import { isPhone } from '@/utils';

import AudioControlPanel from '../audioControlPanel';
import ContactPanel from '../communication';
import FireDelayPanel from '../fireDelayPanel';

import styles from './styles.module.scss';

function ControlPanel({ onSetGameState, shootDelay, started }) {
  const [panelOpen, setPanelOpen] = useState(false);
  const { volume, muted, toggleMute, handleVolumeChange, handleVolumePreview } =
    useAudioState(started);

  const wrapperRef = useRef(null);

  const togglePanel = () => {
    playSound('menuButton-0');
    setPanelOpen((prev) => !prev);
  };

  // Phones: a tap anywhere outside the open panel closes it. That tap does
  // nothing else (no shot, no zoom).
  useEffect(() => {
    if (!panelOpen) return;

    const swallowClick = (e) => {
      e.stopPropagation();
      e.preventDefault();
    };

    const handlePointerDown = (e) => {
      if (!isPhone() || wrapperRef.current?.contains(e.target)) return;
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

  return (
    <div
      ref={wrapperRef}
      className={cls(styles.wrapper, { [styles.topBarClosed]: !panelOpen })}
    >
      <div className={cls(styles.topBar, { [styles.mb0]: !panelOpen })}>
        {!panelOpen && (
          <button onClick={toggleMute} className={styles.muteButton}>
            {muted ? '🔇' : '🔊'}
          </button>
        )}

        <button onClick={togglePanel} className={styles.statusButton}>
          <span>{panelOpen ? '✖' : '≡'}</span>
        </button>
      </div>
      <div
        className={cls(styles.panelBody, {
          [styles.hidden]: !panelOpen,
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
