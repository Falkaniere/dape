// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Statement } from '@/client/statements/read-statement';
import type { StatementsRead } from '@/components/documents/statements-picker';
import { reviewBatch } from '../../fixtures/review-batch';

const push = vi.hoisted(() => vi.fn());
const picked = vi.hoisted(() => ({ value: null as unknown }));
const reviewed = vi.hoisted(() => ({ recorded: [] as string[] }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/components/documents/statements-picker', () => ({ StatementsPicker: ({ onRead }: { onRead: (r: StatementsRead) => void }) => <button type="button" onClick={() => onRead(picked.value as StatementsRead)}>pick</button> }));
vi.mock('@/components/documents/statements-review', () => ({ StatementsReview: ({ statements, onDone }: { statements: Statement[]; onDone: (r: string[]) => void }) => <button type="button" onClick={() => onDone(reviewed.recorded)}>review {statements.map((s) => s.batchId).join()}</button> }));
vi.mock('@/components/documents/statements-payment', () => ({ StatementsPayment: ({ batchIds, onDone }: { batchIds: string[]; onDone: () => void }) => <button type="button" onClick={onDone}>pay {batchIds.join()}</button> }));
import { StatementsImport } from '@/components/documents/statements-import';

const statement = (batchId: string, month: string): Statement => ({ ...reviewBatch({ batchId }), statementMonth: month as never });

function show(pending: Statement[] = [], status = [200]) {
  let n = 0;
  const send = vi.fn<typeof fetch>(async () => new Response('{}', { status: status[n++] ?? 200 }));
  render(<StatementsImport accounts={[]} cards={[]} categories={[]} pending={pending} send={send} />);
  return { send, user: userEvent.setup(), click: async (name: string) => userEvent.setup().click(await screen.findByRole('button', { name })) };
}
beforeEach(() => push.mockClear());

describe('StatementsImport', () => {
  it('reviews from the oldest, asks the payments and ends in the Conversa', async () => {
    picked.value = { statements: [statement('jan', '2027-01'), statement('nov', '2026-11')], recorded: ['dec'], notices: ['x.pdf: não deu.'] };
    reviewed.recorded = ['nov', 'jan'];
    const { send, click } = show();
    await click('pick');
    expect(screen.getByText('x.pdf: não deu.')).toBeInTheDocument();
    await click('review nov,jan');
    await click('pay dec,nov,jan');
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith('/chat'));
    expect(send).toHaveBeenCalledExactlyOnceWith('/api/spending/habits', expect.objectContaining({ body: JSON.stringify({ batch_ids: ['dec', 'nov', 'jan'] }) }));
  });

  it('files already reviewed go straight to the payments', async () => {
    picked.value = { statements: [], recorded: ['dec'], notices: [] };
    const { click } = show();
    await click('pick');
    expect(screen.getByRole('button', { name: 'pay dec' })).toBeInTheDocument();
  });

  it('nothing recorded: says so and shows no result', async () => {
    picked.value = { statements: [statement('jan', '2027-01')], recorded: [], notices: [] };
    reviewed.recorded = [];
    const { send, click } = show();
    await click('pick');
    await click('review jan');
    expect(screen.getByText(/Nenhuma fatura foi anotada/)).toBeInTheDocument();
    expect(send).not.toHaveBeenCalled();
  });

  it('a review left halfway can go on', async () => {
    const { click } = show([statement('nov', '2026-11'), statement('dec', '2026-12')]);
    expect(screen.getByText('Você tem 2 faturas lidas que falta conferir.')).toBeInTheDocument();
    expect(screen.getByText(/a projeção usa o que você realmente gasta/)).toBeInTheDocument();
    await click('Continuar a conferência');
    expect(screen.queryByText(/a projeção usa o que você realmente gasta/)).toBeNull();
    expect(screen.getByRole('button', { name: 'review nov,dec' })).toBeInTheDocument();
  });

  it('a result that failed can be asked again', async () => {
    picked.value = { statements: [], recorded: ['dec'], notices: [] };
    const { click } = show([], [500, 200]);
    await click('pick');
    await click('pay dec');
    expect(await screen.findByRole('alert')).toHaveTextContent('As faturas foram anotadas');
    await click('Tentar de novo');
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith('/chat'));
  });
});
