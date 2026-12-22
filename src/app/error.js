'use client';

import { useEffect } from 'react';

import { reportClientError } from '@/utils/errorReporter';

// Next.js route error boundary: shown if a page throws while rendering. It
// reports the error and lets the player retry without a full reload.
export default function Error({ error, reset }) {
  useEffect(() => {
    reportClientError(error, 'route-error');
  }, [error]);

  return (
    <div
      style={{
        minHeight: '100svh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '16px',
        padding: '24px',
        textAlign: 'center',
      }}
    >
      <h2>Something went wrong.</h2>
      <p>The battle hit a snag. Try again.</p>
      <button onClick={() => reset()}>Try again</button>
    </div>
  );
}
