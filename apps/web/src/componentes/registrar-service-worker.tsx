'use client';

import { useEffect } from 'react';

/** Registra o service worker do shell (só em produção; o SW nunca cacheia /api). */
export function RegistrarServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
      void navigator.serviceWorker.register('/sw.js', { scope: '/' });
    }
  }, []);
  return null;
}
