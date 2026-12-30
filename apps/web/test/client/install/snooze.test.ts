// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { SNOOZE_DAYS, isSnoozed, snooze, wasDismissed } from '@/client/install/snooze';

const NOW = 1_800_000_000_000;
const DAY = 86_400_000;
const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };

describe('install invitation snooze', () => {
  beforeEach(() => localStorage.clear());

  it('is not snoozed before the first dismissal', () => {
    expect(isSnoozed(() => localStorage, NOW)).toBe(false);
  });
  it('stays snoozed for the whole period and then expires', () => {
    snooze(() => localStorage, NOW);
    expect(isSnoozed(() => localStorage, NOW + SNOOZE_DAYS * DAY - 1)).toBe(true);
    expect(isSnoozed(() => localStorage, NOW + SNOOZE_DAYS * DAY)).toBe(false);
  });
  it('remembers a dismissal after the period', () => {
    expect(wasDismissed(localStorage)).toBe(false);
    snooze(() => localStorage, NOW - 2 * SNOOZE_DAYS * DAY);
    expect(wasDismissed(localStorage)).toBe(true);
  });
  it('ignores a corrupted value', () => {
    snooze(() => localStorage, NOW);
    localStorage.setItem(localStorage.key(0) as string, 'x');
    expect(isSnoozed(() => localStorage, NOW)).toBe(false);
  });
  it('counts as snoozed when storage is blocked, so the invitation does not come back on every visit', () => {
    expect(() => snooze(() => blocked, NOW)).not.toThrow();
    expect(isSnoozed(() => blocked, NOW)).toBe(true);
  });
  it('does not throw when merely reaching the storage is forbidden', () => {
    const forbidden = (): Storage => { throw new Error('SecurityError'); };
    expect(() => snooze(forbidden, NOW)).not.toThrow();
    expect(isSnoozed(forbidden, NOW)).toBe(true);
  });
});
