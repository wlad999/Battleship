import cls from 'classnames';

import { playSound, stopAllSound } from '@/audio/soundManager';
import { ENEMY, MODE_ONLINE, PLAYER } from '@/constants';
import { useCountdown } from '@/hooks/useCountdown';
import { createRandomBoard } from '@/online/onlineBoard';
import { initialGameState } from '@/state';

import SurrenderButton from '../surrenderButton';

import styles from './styles.module.scss';

function Header({ gameState, setGameState, online }) {
  const { isPlayerTurn, showShips, started, winner, mode } = gameState;
  const isOnline = mode === MODE_ONLINE;
  const { phase, opponentNick, opponentGone, rematchAsked, endReason, score } =
    online;
  const turnSeconds = useCountdown(online.turnDeadline);

  const handleStart = () => {
    if (isOnline) {
      playSound('button');
      online.ready();
      return;
    }
    playSound('button');
    setGameState((prev) => ({ ...prev, started: true }));
  };

  const handleShowShips = () => {
    playSound('button');
    setGameState((prev) => ({ ...prev, showShips: true }));
  };

  const handlePlaceShips = () => {
    playSound('button');
    const board = createRandomBoard();
    setGameState((prev) => ({ ...prev, [PLAYER]: board }));
  };

  const handleRestart = () => {
    playSound('button');
    stopAllSound();
    playSound('ocean');
    setGameState(initialGameState);
  };

  // Online the server ends the battle (gameOver)
  const handleSurrender = () => {
    if (isOnline) online.surrender();
    else setGameState((prev) => ({ ...prev, winner: ENEMY }));
  };

  let shooter = isPlayerTurn ? PLAYER : ENEMY;
  if (isOnline) shooter = isPlayerTurn ? 'Your' : opponentNick;
  let turnText = ' turn';
  if (isOnline && turnSeconds !== null) turnText += ` · ${turnSeconds}`;

  let resultText =
    winner === ENEMY
      ? "Captain, you've lost! Don't give up, try again!"
      : 'Boom! You sunk ’em all, Admiral! Don’t retire yet — fight another battle for your country!';
  if (isOnline && endReason === 'fled') {
    resultText =
      winner === ENEMY
        ? 'Shameful defeat! You fled the battlefield.'
        : `${opponentNick} fled the battlefield. Victory is yours!`;
  }
  if (isOnline && endReason === 'surrendered' && winner === PLAYER) {
    resultText = `${opponentNick} surrendered. Victory is yours!`;
  }

  return (
    <>
      {!winner && started && (
        <div className={styles.battleRow}>
          <h2 className={cls(styles.title, styles.turn)}>
            <span className={styles.shooter}>{shooter}</span>
            {turnText}
          </h2>
          <div className={cls(styles.toBattleWrapper, styles.surrender)}>
            <SurrenderButton
              className={cls(styles.button, styles.surrenderButton)}
              onSurrender={handleSurrender}
            />
          </div>
        </div>
      )}
      {!started && (
        <div className={styles.startButtonContainer}>
          {(!isOnline || phase === 'placing') && (
            <>
              <button
                className={cls(styles.button, styles.startButton)}
                onClick={handleStart}
              >
                start a battle
              </button>
              <button className={styles.button} onClick={handlePlaceShips}>
                change placement
              </button>
            </>
          )}
        </div>
      )}
      {winner && (
        <>
          <h2 className={cls(styles.title, styles.result)}>
            {resultText}
            {isOnline && score && (
              <span className={styles.score}>
                Score: {score.you} - {score.opponent}
              </span>
            )}
          </h2>
          <div className={styles.toBattleWrapper}>
            {isOnline && !opponentGone && !rematchAsked && (
              <button className={styles.button} onClick={online.rematch}>
                play again
              </button>
            )}
            {/* Opponent left: back to a game vs CPU */}
            {isOnline && opponentGone && (
              <button className={styles.button} onClick={online.leave}>
                To battle!
              </button>
            )}
            {!isOnline && (
              <button className={styles.button} onClick={handleRestart}>
                To battle!
              </button>
            )}
            {winner === ENEMY && !showShips && (
              <button className={styles.button} onClick={handleShowShips}>
                Show all ships
              </button>
            )}
          </div>
        </>
      )}
    </>
  );
}

export default Header;
