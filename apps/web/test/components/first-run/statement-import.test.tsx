// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StatementImport } from '@/components/first-run/statement-import';
import { reviewBatch, reviewItem } from '../../fixtures/review-batch';
import type { ItemReview } from '@/components/documents/batch-review';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => undefined }) }));
vi.mock('@/client/pdf/unlock', () => ({ pdfNeedsPassword: async () => false }));
afterEach(cleanup);

const NEXT = { href: '/first-run', label: 'Continuar com os passos' };
const accounts = [{ id: 'a1', name: 'Conta principal' }];
const item = (over: Partial<ItemReview> = {}): ItemReview => reviewItem({ status: 'needs_data', missing: [{ field: 'paymentMethod', question: 'Foi em qual conta ou cartão?' }], checkedByDefault: false, ...over });
const ready = item({ status: 'pending', missing: [], checkedByDefault: true });

function fake(replies: Record<string, unknown>) {
  const calls: { url: string; body: unknown }[] = [];
  const send = (async (url: string, init?: RequestInit) => {
    calls.push({ url, body: typeof init?.body === 'string' ? JSON.parse(init.body) : null });
    const body = replies[url] ?? {};
    return new Response(JSON.stringify(body), { status: url === '/api/documents' || url.startsWith('/api/registry') ? 201 : 200 });
  }) as typeof fetch;
  return { send, calls };
}

const choose = () => fireEvent.change(screen.getByLabelText('Escolha uma foto ou um PDF'), { target: { files: [new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], 'f.pdf')] } });

const review = (items: ItemReview[]) => reviewBatch({ batchId: 'b1', documentTotal: null, items });

describe('StatementImport', () => {
  it('reads the statement, registers the suggested card, reviews and marks it as paid', async () => {
    const { send, calls } = fake({
      '/api/documents': { document_id: 'd1' },
      '/api/documents/d1/process': { type: 'batch', ...review([item()]), card: { name: 'Banco', closingDay: 3, dueDay: 10 } },
      '/api/registry/cards': { id: 'card1' },
      '/api/batches/b1/payment-method': { type: 'batch', batchId: 'b1', items: [ready] },
      '/api/batches/b1/decide': { confirmed: 1, discarded: 0 },
      '/api/batches/b1/paid': { type: 'paid' },
    });
    render(<StatementImport today="2027-01-05" accounts={accounts} cards={[]} next={NEXT} pending={null} send={send} />);
    choose();
    expect((await screen.findByLabelText<HTMLInputElement>('Nome do cartão')).value).toBe('Banco');
    expect(screen.getByLabelText<HTMLInputElement>('Dia que a fatura fecha').value).toBe('3');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar cartão' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Já paguei' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Anotar 1 lançamento' }));
    expect(await screen.findByText('Anotei o pagamento dessa fatura.')).toBeTruthy();
    expect(calls.find((c) => c.url === '/api/registry/cards')?.body).toMatchObject({ name: 'Banco', closing_day: 3, due_day: 10, payment_account_id: 'a1' });
    expect(calls.find((c) => c.url === '/api/batches/b1/payment-method')?.body).toEqual({ payment_method_id: 'card1' });
  });

  it('leads to the next step, with or without the statement', () => {
    render(<StatementImport today="2027-01-05" accounts={accounts} cards={[]} next={NEXT} pending={null} send={fake({}).send} />);
    expect(screen.getByRole('link', { name: 'Agora não' })).toHaveAttribute('href', '/first-run?step=card');
    cleanup();
    render(<StatementImport today="2027-01-05" accounts={accounts} cards={[]} next={NEXT} pending={review([ready])} send={fake({}).send} />);
    expect(screen.getByRole('link', { name: 'Continuar com os passos' })).toHaveAttribute('href', '/first-run');
  });

  it('resumes a review that already has its card', () => {
    render(<StatementImport today="2027-01-05" accounts={accounts} cards={[]} next={NEXT} pending={review([ready])} send={fake({}).send} />);
    fireEvent.click(screen.getByRole('button', { name: 'Já paguei' }));
    expect(screen.getByRole('button', { name: 'Anotar 1 lançamento' })).toBeTruthy();
  });

  it('offers a registered card instead of a new one', async () => {
    const { send, calls } = fake({ '/api/batches/b1/payment-method': { type: 'batch', batchId: 'b1', items: [ready] } });
    render(<StatementImport today="2027-01-05" accounts={accounts} cards={[{ id: 'card9', name: 'Visa' }]} next={NEXT} pending={review([item()])} send={send} />);
    fireEvent.click(screen.getByRole('button', { name: 'Usar Visa' }));
    expect(await screen.findByRole('button', { name: 'Já paguei' })).toBeTruthy();
    expect(calls[0]?.body).toEqual({ payment_method_id: 'card9' });
  });

  it('shows the reading failure', async () => {
    const { send } = fake({ '/api/documents': { document_id: 'd1' }, '/api/documents/d1/process': { type: 'failure', text: 'Não consegui ler agora.' } });
    render(<StatementImport today="2027-01-05" accounts={accounts} cards={[]} next={NEXT} pending={null} send={send} />);
    choose();
    expect((await screen.findByRole('alert')).textContent).toBe('Não consegui ler agora.');
  });

  it('does not put a document that is not a card statement on a card', async () => {
    const { send } = fake({ '/api/documents': { document_id: 'd1' }, '/api/documents/d1/process': { type: 'batch', batchId: 'b1', warnings: [], items: [item()], card: null } });
    render(<StatementImport today="2027-01-05" accounts={accounts} cards={[]} next={NEXT} pending={null} send={send} />);
    choose();
    expect((await screen.findByRole('alert')).textContent).toContain('não parece uma fatura de cartão');
    expect(screen.queryByRole('button', { name: 'Salvar cartão' })).toBeNull();
  });

  it('asks when an unpaid statement will be paid and schedules it', async () => {
    const { send, calls } = fake({ '/api/batches/b1/decide': { confirmed: 1, discarded: 0 }, '/api/batches/b1/paid': { type: 'scheduled' } });
    render(<StatementImport today="2027-01-05" accounts={accounts} cards={[]} next={NEXT} pending={review([ready])} send={send} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ainda não' }));
    fireEvent.change(screen.getByLabelText('Quando você vai pagar?'), { target: { value: '2027-01-12' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Anotar 1 lançamento' }));
    expect(await screen.findByText('Anotei o pagamento para o dia que você escolheu.')).toBeTruthy();
    expect(calls.find((c) => c.url === '/api/batches/b1/paid')?.body).toEqual({ pay_on: '2027-01-12' });
  });

  it('retries only the assignment when the card was already saved', async () => {
    let assigns = 0;
    const urls: string[] = [];
    const send = (async (url: string) => {
      urls.push(url);
      if (url === '/api/registry/cards') return new Response(JSON.stringify({ id: 'card1' }), { status: 201 });
      return new Response(JSON.stringify(++assigns === 1 ? {} : { items: [ready] }), { status: assigns === 1 ? 500 : 200 });
    }) as typeof fetch;
    render(<StatementImport today="2027-01-05" accounts={accounts} cards={[]} next={NEXT} pending={review([item()])} send={send} />);
    fireEvent.change(screen.getByLabelText('Nome do cartão'), { target: { value: 'Banco' } });
    fireEvent.change(screen.getByLabelText('Dia que a fatura fecha'), { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText('Dia que a fatura vence'), { target: { value: '10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar cartão' }));
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar cartão' }));
    await screen.findByRole('button', { name: 'Já paguei' });
    expect(urls.filter((u) => u === '/api/registry/cards')).toHaveLength(1);
  });
});
