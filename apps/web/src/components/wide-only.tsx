'use client';

import { useState } from 'react';
import type { ReactNode } from 'react';
import { useWide } from './use-wide';

/**
 * Mounted from the first time the computer layout shows, so the page of a phone never has a second copy of a form.
 * It stays mounted when the window gets narrow (a tablet turned, a zoom): what was typed is not lost. The parent hides it.
 */
export function WideOnly({ children }: { children: ReactNode }) {
  const wide = useWide();
  const [mounted, setMounted] = useState(false);
  if (wide && !mounted) setMounted(true);
  return mounted ? children : null;
}
