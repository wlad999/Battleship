import { useEffect, useState } from 'react';

import { playSound } from '@/audio/soundManager';

const CONFIRM_MS = 3000;

// Two clicks: the first one asks "sure?", the second one ends the battle.
// Without the second click the question goes away by itself.
function SurrenderButton({ className, onSurrender }) {
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    if (!asking) return;
    const timer = setTimeout(() => setAsking(false), CONFIRM_MS);
    return () => clearTimeout(timer);
  }, [asking]);

  const handleClick = (e) => {
    // The second half of a double click is not an answer
    if (e.detail > 1 && asking) return;
    playSound('button');
    setAsking(!asking);
    if (asking) onSurrender();
  };

  return (
    <button className={className} onClick={handleClick}>
      {asking ? 'sure?' : 'surrender'}
    </button>
  );
}

export default SurrenderButton;
