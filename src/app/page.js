'use client';

import { useState } from 'react';

import cls from 'classnames';

import { useAudioUnlock } from '@/hooks/useAudioUnlock';
import { useCpuAutoShoot } from '@/hooks/useCpuAutoShoot';
import { useGameAudio } from '@/hooks/useGameAudio';
import { useGameOverCheck } from '@/hooks/useGameOverCheck';
import { initialGameState } from '@/state';

import Animations from './components/animations';
import ControlPanel from './components/controlPanel';
import Field from './components/field';
import Header from './components/header';

import styles from './page.module.css';

export default function Home() {
  const [gameState, setGameState] = useState(initialGameState);
  const { started, winner, shootDelay, isPlayerTurn } = gameState;
  // Phone portrait: own field enlarged over the enemy field (see FieldView)
  const [ownFieldZoomed, setOwnFieldZoomed] = useState(false);

  useGameOverCheck({ gameState, setGameState });
  useCpuAutoShoot({ gameState, setGameState });
  useAudioUnlock();
  useGameAudio(started, winner);

  return (
    <div className={cls(styles.container, { [styles.start]: started })}>
      <ControlPanel
        onSetGameState={setGameState}
        shootDelay={shootDelay}
        started={started}
      />
      <Header gameState={gameState} setGameState={setGameState} />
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
          zoomed={ownFieldZoomed}
          setZoomed={setOwnFieldZoomed}
        />
        <Field
          gameState={gameState}
          setGameState={setGameState}
          zoomed={ownFieldZoomed}
          setZoomed={setOwnFieldZoomed}
          isPlayer
        />
      </div>
    </div>
  );
}
