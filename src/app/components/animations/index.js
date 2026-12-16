import dynamic from 'next/dynamic';

import { ENEMY, PLAYER } from '@/constants';

const Firework = dynamic(() => import('../firework'));
const LossAnimation = dynamic(() => import('../loss'));
const Stopwatch = dynamic(() => import('../stopwatch'));

function Animations({ winner = null, started, isPlayerTurn, shootDelay }) {
  if (winner === PLAYER) {
    return <Firework />;
  }
  if (winner === ENEMY) {
    return <LossAnimation />;
  }
  if (!winner && started && !isPlayerTurn && shootDelay > 0) {
    return <Stopwatch />;
  }
  return null;
}

export default Animations;
