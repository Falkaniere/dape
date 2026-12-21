'use client';

import { useEffect } from 'react';
import { detectInstallPlatform } from '../../client/install/platform';
import { installPromptStore } from '../../client/install/prompt-store';
import type { InstallPromptStore } from '../../client/install/prompt-store';

/** Lives in the root layout: the browser may offer the installation before the user reaches the signed-in screens. */
export function CaptureInstallPrompt({ store = installPromptStore }: { store?: InstallPromptStore }) {
  useEffect(() => {
    // Only Android shows our button; elsewhere the browser's own install banner must stay.
    if (detectInstallPlatform(navigator) === 'android') return store.connect(window);
    return undefined;
  }, [store]);
  return null;
}
