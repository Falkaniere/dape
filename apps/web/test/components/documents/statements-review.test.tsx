// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Statement } from '@/client/statements/read-statement';
import { StatementsReview } from '@/components/documents/statements-review';
import { reviewBatch, reviewItem } from '../../fixtures/review-batch';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => undefined }) }));
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const missing = [{ field: 'paymentMethod', question: 'Foi em qual conta ou cartão?' }];
const statement = (batchId: string, month: string, over = {}): Statement => ({ ...reviewBatch({ batchId, documentTotal: null, items: [reviewItem({ missing, checkedByDefault: false, ...over })] }), statementMonth: month as never, card: { name: 'Banco', closingDay: 3, dueDay: 10 } });

function show(statements: Statement[], decide: (url: string) => unknown = () => ({ confirmed: 1, discarded: 0 }), fail = new Set<number>()) {
  let n = 0;
  const send = vi.fn<typeof fetch>(async (url) => {
    if (fail.has(++n)) return json(500, {});
    return json(200, String(url).endsWith('/decide') ? decide(String(url)) : { items: [reviewItem({ description: `Compra ${String(url).split('/')[3]}` })] });
  });
  const onDone = vi.fn();
  render(<StatementsReview statements={statements} accounts={[{ id: 'a1', name: 'Conta' }]} cards={[{ id: 'c1', name: 'Visa' }]} categories={[]} onDone={onDone} send={send} />);
  return { onDone, user: userEvent.setup(), urls: () => send.mock.calls.map((c) => c[0]) };
}

describe('StatementsReview', () => {
  it('asks the card once and puts the next statement on it only when it opens', async () => {
    const { onDone, user, urls } = show([statement('b1', '2026-11'), statement('b2', '2026-12')]);
    await user.click(screen.getByRole('button', { name: 'Usar Visa' }));
    expect(await screen.findByText('Compra b1')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Anotar 1 lançamento' }));
    const next = await screen.findByRole('button', { name: 'Conferir a fatura de dezembro' });
    expect(urls()).toEqual(['/api/batches/b1/payment-method', '/api/batches/b1/decide']);
    await user.click(next);
    expect(await screen.findByText('Compra b2')).toBeInTheDocument();
    expect(screen.queryByText('De qual cartão é essa fatura?')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Anotar 1 lançamento' }));
    await user.click(await screen.findByRole('button', { name: 'Continuar' }));
    expect(onDone).toHaveBeenCalledExactlyOnceWith(['b1', 'b2']);
  });

  it('asks the card again when the statement looks like another card, or does not say', async () => {
    const others: [string, Statement['card']][] = [['another bank', { name: 'Outro', closingDay: 3, dueDay: 10 }], ['another due day', { name: 'Banco', closingDay: 15, dueDay: 22 }], ['read before', undefined]];
    for (const [, card] of others) {
      const { user } = show([statement('b1', '2026-11'), { ...statement('b2', '2026-12'), card } as Statement]);
      await user.click(screen.getByRole('button', { name: 'Usar Visa' }));
      expect(await screen.findByText(/Fatura 1 de 2, de novembro. Cartão: Visa/)).toBeInTheDocument();
      await user.click(await screen.findByRole('button', { name: 'Anotar 1 lançamento' }));
      await user.click(await screen.findByRole('button', { name: 'Conferir a fatura de dezembro' }));
      expect(screen.getByText('De qual cartão é essa fatura?')).toBeInTheDocument();
      expect(screen.getByText(/Fatura 2 de 2/)).toHaveFocus();
      cleanup();
    }
  });

  it('one that already has its card is compared again with what is recorded', async () => {
    const { urls } = show([statement('b1', '2026-11', { missing: [] })]);
    expect(await screen.findByText('Compra b1')).toBeInTheDocument();
    expect(urls()).toEqual(['/api/batches/b1/reopen']);
  });

  it('a discarded one is not told as recorded, and undoing it takes the way on back', async () => {
    const { onDone, user } = show([statement('b1', '2026-11', { missing: [] })], () => ({ confirmed: 0, discarded: 1 }));
    await user.click(await screen.findByRole('button', { name: 'Descartar todos' }));
    expect(await screen.findByRole('button', { name: 'Continuar' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Desfazer' }));
    expect(await screen.findByText('Compra b1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Continuar' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Descartar todos' }));
    await user.click(await screen.findByRole('button', { name: 'Continuar' }));
    expect(onDone).toHaveBeenCalledExactlyOnceWith([]);
  });

  it('one that did not open can be tried again', async () => {
    const { user } = show([statement('b1', '2026-11', { missing: [] })], undefined, new Set([1]));
    await user.click(await screen.findByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('Compra b1')).toBeInTheDocument();
  });
});
