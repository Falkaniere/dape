'use client';

import { useEffect } from 'react';
import { installPromptStore } from '../../client/install/prompt-store';
import type { InstallPromptStore } from '../../client/install/prompt-store';

/** Lives in the root layout: the browser may offer the installation before the user reaches the signed-in screens. */
export function CaptureInstallPrompt({ store = installPromptStore }: { store?: InstallPromptStore }) {
  useEffect(() => store.connect(window), [store]);
  return null;
}
