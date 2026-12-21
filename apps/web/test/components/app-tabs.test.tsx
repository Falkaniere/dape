import { describe, expect, it } from 'vitest';
import { APP_TABS, tabActive } from '@/components/app-tabs';

describe('app tabs', () => {
  it('are Map, Chat, Accounts and Reserve, in this order', () => {
    expect(APP_TABS.map((a) => a.href)).toEqual(['/map', '/chat', '/accounts', '/reserve']);
  });
  it('the tab applies to the route and its subroutes, not to similar prefixes', () => {
    expect(tabActive('/accounts', '/accounts')).toBe(true);
    expect(tabActive('/accounts/new', '/accounts')).toBe(true);
    expect(tabActive('/contasx', '/accounts')).toBe(false);
    expect(tabActive('/map', '/accounts')).toBe(false);
  });
});
