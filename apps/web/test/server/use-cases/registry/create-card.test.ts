import { describe, expect, it } from 'vitest';
import { createCard } from '@/server/use-cases/registry/create-card';
import { TX, depFake } from './fakes';

describe('createCard', () => {
  it('inserts the card with the closing and due days', async () => {
    const { dep, lines } = depFake();
    await createCard(dep, TX, { idempotencyKey: 'k', type: 'cards', name: 'Itaú', closingDay: 3, dueDay: 10, paymentAccountId: 'c1' });
    expect(lines[0]).toMatchObject({ type: 'cards', closingDay: 3, dueDay: 10, paymentAccountId: 'c1' });
  });
});
