'use client';

import { useEffect } from 'react';

import { initErrorReporting } from '@/utils/errorReporter';

// Installs the global error handlers once, on the client only. Renders nothing.
export default function ErrorReporter() {
  useEffect(() => {
    initErrorReporting();
  }, []);
  return null;
}
