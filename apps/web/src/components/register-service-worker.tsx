'use client';

import { useEffect } from 'react';

/** Registers the shell's service worker (production only; the SW never caches /api). */
export function RegisterServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
      void navigator.serviceWorker.register('/sw.js', { scope: '/' });
    }
  }, []);
  return null;
}
