import { useEffect, useRef } from 'react';

// The latest value for callbacks and timers that must not be recreated when
// it changes. Read it as ref.current, never while rendering.
export function useLatest(value) {
  const ref = useRef(value);
  useEffect(() => {
    ref.current = value;
  });
  return ref;
}
