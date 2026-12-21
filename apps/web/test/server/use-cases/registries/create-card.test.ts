import { describe, expect, it } from 'vitest';
import { createCard } from '@/server/use-cases/registries/create-card';
import { TX, depFalse } from './fakes';

describe('createCard', () => {
  it('inserts the card with the closing and due days', async () => {
    const { dep, lines } = depFalse();
    await createCard(dep, TX, { idempotencyKey: 'k', type: 'cards', name: 'Itaú', dayClosing: 3, dayDueDate: 10, accountPaymentId: 'c1' });
    expect(lines[0]).toMatchObject({ type: 'cards', dayClosing: 3, dayDueDate: 10, accountPaymentId: 'c1' });
  });
});
