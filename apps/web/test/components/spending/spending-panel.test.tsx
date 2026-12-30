// @vitest-environment jsdom
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));

import { SpendingPanel } from '@/components/spending/spending-panel';
import { TODAY, reais, reply, spendingView } from '../../fixtures/spending-view';

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.open = false; this.dispatchEvent(new Event('close')); };
});
beforeEach(() => router.refresh.mockClear());

const paymentMethods = [{ id: 'card', name: 'Nubank', type: 'card' as const }, { id: 'cc', name: 'Conta', type: 'account' as const }];
function show(view = spendingView, saved: unknown = {}) {
  const send = vi.fn(async (url: string, init?: RequestInit) => (init === undefined ? reply(500) : reply(url === '/api/transactions' ? 201 : 200, saved)));
  render(<SpendingPanel spending={view} today={TODAY} paymentMethods={paymentMethods} send={send as never} />);
  return send;
}

describe('SpendingPanel', () => {
  it('answers in the title, then the categories, then the other people, then the sum', () => {
    show();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Mercado e Comer fora passaram do teto');
    expect(screen.getByText('Fatura que fecha segunda, 25 de janeiro')).toBeInTheDocument();
    expect(screen.getByText(/= fatura de R\$ 3\.880 até hoje/)).toBeInTheDocument();
    const text = document.body.textContent;
    expect(text.indexOf('Saída planejada')).toBeLessThan(text.indexOf('De Irmão: R$ 240'));
  });
  it('says under the title what still fits in total and who used the room of the others', () => {
    show();
    expect(screen.getByText('No total, ainda cabem R$ 323 nesta fatura. Mercado e Comer fora já usaram R$ 142 do espaço das outras.')).toBeInTheDocument();
  });
  it('tapping a category changes its ceiling, closes and reloads', async () => {
    const send = show();
    await userEvent.click(screen.getByRole('button', { name: /^Mercado/ }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Salvar' }));
    expect(send.mock.calls[0]?.[0]).toBe('/api/category-ceilings');
    expect(router.refresh).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('"Sem categoria" opens the list to classify, which stays open to go on', async () => {
    show({ ...spendingView, categories: [{ id: null, label: 'Sem categoria', spent: reais(9), ceiling: null, left: null }], toClassify: [{ id: 'groceries', date: TODAY, description: 'groceries', amount: reais(9), category: null }] });
    await userEvent.click(screen.getByRole('button', { name: /Sem categoria/ }));
    const dialog = within(screen.getByRole('dialog', { name: 'Classificar gastos' }));
    expect(dialog.getAllByRole('combobox')).toHaveLength(1);
    await userEvent.selectOptions(dialog.getByRole('combobox'), 'Lazer');
    expect(router.refresh).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
  it('correcting sends what it replaces and says what happened', async () => {
    const send = show();
    await userEvent.click(screen.getByRole('button', { name: /^groceries/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Corrigir' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Corrigir lançamento' }));
    expect(dialog.getByLabelText('Categoria')).toHaveDisplayValue('Mercado');
    await userEvent.click(dialog.getByRole('button', { name: 'Salvar' }));
    expect(JSON.parse(send.mock.calls[0]?.[1]?.body as string)).toMatchObject({ replaces_transaction_id: 'groceries', amount_text: '1.180,00', category: 'mercado', payment_method_id: 'card' });
    expect(await screen.findByText('Corrigido: groceries.')).toBeInTheDocument();
  });
  it('a correction whose first attempt had already been saved does not claim the change entered', async () => {
    show(spendingView, { repeated: true });
    await userEvent.click(screen.getByRole('button', { name: /^groceries/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Corrigir' }));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText(/essa mudança não entrou/)).toBeInTheDocument();
    expect(screen.queryByText(/^Corrigido/)).toBeNull();
  });
  it('records that someone paid, into an account and never a card', async () => {
    show();
    await userEvent.click(screen.getByRole('button', { name: 'Anotar quando pagar' }));
    expect(within(screen.getByLabelText('Em qual conta')).getAllByRole('option').map((o) => o.textContent)).toEqual(['Conta']);
    await userEvent.click(screen.getByRole('button', { name: 'Anotar pagamento' }));
    expect(await screen.findByText('Anotado: Irmão pagou.')).toBeInTheDocument();
  });
  it('without anything spent, it still says so', () => {
    show({ ...spendingView, categories: [], people: [], transactions: [] });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Nenhum gasto até agora');
  });
});
