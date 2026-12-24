'use client';

import { useState } from 'react';

import cls from 'classnames';

import { MODE_CPU, ZOOM_STATUS } from '@/constants';
import { useAudioUnlock } from '@/hooks/useAudioUnlock';
import { useCloseZoom } from '@/hooks/useCloseZoom';
import { useCpuAutoShoot } from '@/hooks/useCpuAutoShoot';
import { useGameAudio } from '@/hooks/useGameAudio';
import { useGameOverCheck } from '@/hooks/useGameOverCheck';
import { useOnlineGame } from '@/hooks/useOnlineGame';
import { useSavedBattle } from '@/hooks/useSavedBattle';
import { useSavedFleet } from '@/hooks/useSavedFleet';
import { useStartHint } from '@/hooks/useStartHint';
import { useTabSignal } from '@/hooks/useTabSignal';
import { initialGameState } from '@/state';

import Animations from './components/animations';
import ControlPanel from './components/controlPanel';
import Field from './components/field';
import Header from './components/header';
import OnlinePanel from './components/onlinePanel';

import styles from './page.module.css';

export default function Home() {
  const [gameState, setGameState] = useState(initialGameState);
  const { started, winner, shootDelay, isPlayerTurn } = gameState;
  // Phone portrait: { target: ZOOM_FIELD | ZOOM_STATUS, covers } or null.
  // covers = the enlarged panel overlaps the enemy field. See FieldView.
  const [zoom, setZoom] = useState(null);
  // Nothing stays enlarged after a start or a restart
  const [prevStarted, setPrevStarted] = useState(started);
  if (started !== prevStarted) {
    setPrevStarted(started);
    setZoom(null);
  }

  useCloseZoom({ zoom, setZoom, started });
  useSavedFleet({ gameState, setGameState });
  useSavedBattle({ gameState, setGameState });
  const online = useOnlineGame({ gameState, setGameState });
  useGameOverCheck({ gameState, setGameState });
  useCpuAutoShoot({ gameState, setGameState });
  useAudioUnlock({ inBattle: started && !winner });
  const { startHint, showStartHint } = useStartHint(gameState);
  // Online: until "start a battle", then the fleet is on the server
  const canPlaceShips =
    !started && (gameState.mode === MODE_CPU || online.phase === 'placing');
  let waitingTitle = null;
  if (online.phase === 'hosting' && online.linkSent) {
    waitingTitle = 'Waiting for a friend…';
  } else if (online.queue.inQueue) waitingTitle = 'Searching…';
  useTabSignal({ waitingTitle, attention: online.attention });
  useGameAudio(started, winner);

  return (
    <div className={cls(styles.container, { [styles.start]: started })}>
      <ControlPanel
        onSetGameState={setGameState}
        shootDelay={shootDelay}
        started={started}
        online={online}
      />
      <Header
        gameState={gameState}
        setGameState={setGameState}
        online={online}
      />
      <OnlinePanel
        online={online}
        mode={gameState.mode}
        started={started}
        isPlayerTurn={isPlayerTurn}
        winner={winner}
        startHint={startHint}
      />
      <Animations
        winner={winner}
        started={started}
        isPlayerTurn={isPlayerTurn}
        shootDelay={shootDelay}
      />
      <div className={styles.page}>
        <Field
          gameState={gameState}
          setGameState={setGameState}
          zoom={zoom}
          setZoom={setZoom}
          onlineShoot={online.shoot}
          onEarlyShot={showStartHint}
        />
        <Field
          gameState={gameState}
          setGameState={setGameState}
          zoom={zoom}
          setZoom={setZoom}
          canPlaceShips={canPlaceShips}
          isPlayer
        />
        {zoom?.target === ZOOM_STATUS && (
          <>
            {/* Panel under the enlarged statuses; a tap puts them back */}
            <div className={styles.statusPanel} onClick={() => setZoom(null)} />
            {/* Empty spot where the statuses normally stand; same tap */}
            <div className={styles.statusSpot} onClick={() => setZoom(null)} />
          </>
        )}
      </div>
    </div>
  );
}
