'use client';

import { useSyncExternalStore } from 'react';

/** The same width as Tailwind's `lg:`. */
const WIDE_QUERY = '(min-width: 64rem)';

const query = (): MediaQueryList | null => (typeof window.matchMedia === 'function' ? window.matchMedia(WIDE_QUERY) : null);

function subscribe(onChange: () => void): () => void {
  const q = query();
  q?.addEventListener('change', onChange);
  return () => q?.removeEventListener('change', onChange);
}

/** Whether the computer layout is showing. The server does not know, so the first render says no. */
export function useWide(): boolean {
  return useSyncExternalStore(subscribe, () => query()?.matches ?? false, () => false);
}
