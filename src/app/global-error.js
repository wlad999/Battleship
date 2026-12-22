'use client';

import { useEffect } from 'react';

import { reportClientError } from '@/utils/errorReporter';

// Catches errors thrown in the root layout itself. It replaces the whole page,
// so it must render its own <html>/<body>. Reports the error, then lets the
// player reload.
export default function GlobalError({ error, reset }) {
  useEffect(() => {
    reportClientError(error, 'global-error');
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          minHeight: '100svh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '16px',
          padding: '24px',
          textAlign: 'center',
          fontFamily: 'sans-serif',
        }}
      >
        <h2>Something went wrong.</h2>
        <p>The battle hit a snag. Please reload.</p>
        <button onClick={() => reset()}>Reload</button>
      </body>
    </html>
  );
}
