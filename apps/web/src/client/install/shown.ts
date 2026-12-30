import { wasDismissed } from './snooze';

/** Set by the server: Safari erases what scripts store after 7 days without a visit, and who uses the icon stops visiting. */
export const INSTALL_SHOWN_COOKIE = 'dape-install-shown';
export const INSTALL_SHOWN_MAX_AGE = 60 * 60 * 24 * 400;

const KEY = INSTALL_SHOWN_COOKIE;

/** Whether the server already keeps it. */
export const isKept = (cookies: string): boolean => cookies.split('; ').includes(`${INSTALL_SHOWN_COOKIE}=1`);

/** Whether this browser already showed the invitation. Blocked storage counts as shown: better no invitation than one on every visit. */
export function wasShown(storage: () => Pick<Storage, 'getItem'>, cookies: string): boolean {
  if (isKept(cookies)) return true;
  try {
    return storage().getItem(KEY) !== null || wasDismissed(storage());
  } catch {
    return true;
  }
}

/** Kept in the browser at once and by the server for longer; without a connection, the next screen tries again. */
export function markShown(storage: () => Pick<Storage, 'setItem'>, send: typeof fetch): void {
  try {
    storage().setItem(KEY, '1');
  } catch {
    // Blocked storage: `wasShown` already treats it as shown.
  }
  send('/api/install/shown', { method: 'POST', keepalive: true }).catch(() => undefined);
}
