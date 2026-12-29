'use client';

import type { ReactNode } from 'react';
import { useWide } from './use-wide';

/** Mounted only in the computer layout: hidden with CSS, a second copy of a form would still be in the page of a phone. */
export function WideOnly({ children }: { children: ReactNode }) {
  return useWide() ? children : null;
}
