export type InstallPlatform = 'ios' | 'android';

/** Mobile platform where the app can go to the home screen, or null (computers and browsers embedded in other iOS apps). */
export function detectInstallPlatform({ userAgent, maxTouchPoints }: Pick<Navigator, 'userAgent' | 'maxTouchPoints'>): InstallPlatform | null {
  if (/Android/.test(userAgent)) return 'android';
  // iPadOS identifies itself as a Mac; only the touch screen tells them apart.
  const isIos = /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  // Embedded browsers (Instagram, Facebook…) have no "Safari/" token and cannot add to the home screen.
  // The Google app does send it, hence the extra "GSA/" check.
  return isIos && /Safari\//.test(userAgent) && !/GSA\//.test(userAgent) ? 'ios' : null;
}

/** True when the page is already running as an installed app. */
export function isInstalled(view: Window): boolean {
  const { standalone } = view.navigator as Navigator & { standalone?: boolean };
  return standalone === true || view.matchMedia('(display-mode: standalone)').matches;
}
