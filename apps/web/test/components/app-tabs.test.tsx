import { describe, expect, it } from 'vitest';
import { TABS_APP, activeTab } from '@/components/app-tabs';

describe('app tabs', () => {
  it('are Agora, Gastos, Conversa, Projeção and Contas, in this order', () => {
    expect(TABS_APP.map((a) => a.href)).toEqual(['/now', '/spending', '/chat', '/outlook', '/accounts']);
  });
  it('a tab matches the route and its sub-routes, not look-alike prefixes', () => {
    expect(activeTab('/accounts', '/accounts')).toBe(true);
    expect(activeTab('/accounts/newItem', '/accounts')).toBe(true);
    expect(activeTab('/contasx', '/accounts')).toBe(false);
    expect(activeTab('/outlook', '/accounts')).toBe(false);
  });
});
