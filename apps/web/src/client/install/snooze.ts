export const SNOOZE_DAYS = 30;

const KEY = 'dape-install-dismissed-at';
const PERIOD_MS = SNOOZE_DAYS * 86_400_000;

/** Whether the invitation was ever dismissed in this browser. */
export const wasDismissed = (storage: Pick<Storage, 'getItem'>): boolean => storage.getItem(KEY) !== null;

/** Whether the invitation was dismissed recently. Blocked storage counts as snoozed: better no invitation than one on every visit. */
export function isSnoozed(storage: () => Pick<Storage, 'getItem'>, now: number): boolean {
  try {
    const dismissedAt = Number(storage().getItem(KEY) ?? Number.NaN);
    return now - dismissedAt < PERIOD_MS;
  } catch {
    return true;
  }
}

export function snooze(storage: () => Pick<Storage, 'setItem'>, now: number): void {
  try {
    storage().setItem(KEY, String(now));
  } catch {
    // Blocked storage: `isSnoozed` already treats it as snoozed.
  }
}
