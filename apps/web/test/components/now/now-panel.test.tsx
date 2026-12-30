// @vitest-environment jsdom
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Snapshot } from '@dape/core';
const router = vi.hoisted(() => ({ refresh: vi.fn(), replace: vi.fn() }));
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
import { NowPanel } from '@/components/now/now-panel';
import { getNow } from '@/server/use-cases/get-now';
import { getMonthSettlement } from '@/server/use-cases/settlement/get-month-settlement';
import { TODAY, aboveCeilingSnapshot, nowSnapshot, shortMonthSnapshot } from '../../fixtures/now-snapshot';

beforeAll(() => {
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.open = false; this.dispatchEvent(new Event('close')); };
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.open = true; };
});
beforeEach(() => router.refresh.mockClear());

const paymentMethods = [{ id: 'cc', name: 'Conta', type: 'account' as const }, { id: 'card', name: 'Cartão principal', type: 'card' as const }];
const show = (s: Snapshot, send = vi.fn(async () => Response.json({ transaction_id: 't', transaction_ids: ['t'], summary: 'ok', effects: [] }, { status: 201 }))) => {
  render(<NowPanel now={getNow(s, TODAY)} settlement={getMonthSettlement(s, TODAY)} categories={[]} paymentMethods={paymentMethods} send={send as never} />);
  return send;
};

describe('NowPanel', () => {
  it('within the ceiling: how much still fits, the warning, the dates, the balance and the next bill', () => {
    show(nowSnapshot);
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Ainda cabem R$ 323 nesta fatura');
    expect(screen.getByText(/Se continuar assim/)).toBeInTheDocument();
    expect(screen.getByText(/Fecha segunda, 25 de janeiro/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Saldo hoje/ })).toHaveTextContent('R$ 1.245');
  });
  it('a month that ends below zero is said before anything else in the second group', () => {
    show(shortMonthSnapshot);
    expect(screen.getByText('Vai faltar dinheiro em janeiro').closest('[data-group=context]')).not.toBeNull();
    expect(screen.queryByText('Dentro do teto')).not.toBeInTheDocument();
  });
  it('the pace goes right under the number; the sum of the ceiling opens the second group, before the dates', () => {
    show(nowSnapshot);
    const group = screen.getByText(/Fecha segunda, 25 de janeiro/).closest('[data-group=context]');
    expect(group).toContainElement(screen.getAllByText('Teto da fatura')[0] as HTMLElement);
    expect(group).not.toContainElement(screen.getByText(/Se continuar assim/));
    expect(group).not.toContainElement(screen.getByRole('heading', { level: 2 }));
  });
  it('above the ceiling: what passed, without the card of who is within it', () => {
    show(aboveCeilingSnapshot);
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Passou R$ 407 do teto desta fatura');
    expect(screen.queryByText('Você costuma gastar')).not.toBeInTheDocument();
  });
  it('records an expense in a sheet, with the card already chosen, and updates the screen', async () => {
    const send = show(nowSnapshot);
    await userEvent.click(screen.getByRole('button', { name: 'Lançar gasto' }));
    const sheet = within(screen.getByRole('dialog'));
    expect(sheet.getByLabelText('Conta ou cartão')).toHaveValue('card');
    expect(sheet.getByText('Entra na fatura que vence em 5 de fevereiro.')).toBeInTheDocument();
    expect(sheet.getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
    await userEvent.type(sheet.getByLabelText('Valor'), '10');
    await userEvent.type(sheet.getByLabelText('O que foi'), 'pão');
    await userEvent.click(sheet.getByRole('button', { name: 'Salvar' }));
    expect(send).toHaveBeenCalledWith('/api/transactions', expect.anything());
    expect(router.refresh).toHaveBeenCalled();
    await userEvent.click(sheet.getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
  it('without a card: what is missing, and adding it from there', async () => {
    show({ ...nowSnapshot, cards: [], transactions: [], installments: [], statements: [] });
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Cadastre seu cartão para ver quanto cabe');
    expect(screen.queryByRole('button', { name: 'Lançar gasto' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar cartão' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Dia que a fatura fecha');
  });
  it('who does not use a card sees how the month ends, records an expense and can still add a card', async () => {
    const s: Snapshot = { ...nowSnapshot, cards: [], transactions: [], installments: [], statements: [] };
    render(<NowPanel now={getNow(s, TODAY, { noCard: true })} settlement={null} categories={[]} paymentMethods={paymentMethods.slice(0, 1)} send={vi.fn() as never} />);
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Janeiro termina em −R$ 3.855');
    expect(screen.getByRole('button', { name: 'Lançar gasto' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar cartão' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Dia que a fatura fecha');
  });
  it('at the end of the first access, the tour starts here and leaves the focus on the screen when it ends', async () => {
    const rects = vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);
    window.history.replaceState(null, '', '/now?tour=1');
    show(nowSnapshot);
    expect(screen.getByRole('dialog', { name: 'Esta é a sua tela principal' })).toHaveTextContent('1 de 2');
    await userEvent.click(screen.getByRole('button', { name: 'Pular tour' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(router.replace).toHaveBeenCalledWith('/now');
    expect(window.location.search).toBe(''); // right away: leaving before the replace ends must not bring the tour back
    expect(document.activeElement).toContainElement(screen.getByRole('heading', { level: 2 }));
    rects.mockRestore();
  });
  it('asks about what was due before the balance, and nothing when there is no doubt', () => {
    const unpaid = { ...nowSnapshot, transactions: nowSnapshot.transactions.filter((t) => t.id !== 'paid-cycle-jan') };
    show(unpaid);
    expect(screen.getByRole('checkbox', { name: /Fatura Cartão principal, dia 5/ })).toBeInTheDocument();
  });
  it('does not ask when only what is still to be due is unpaid', () => {
    show(nowSnapshot);
    expect(screen.queryByText('O que já passou pelo seu saldo?')).not.toBeInTheDocument();
  });
  it('incomplete data: the questions, with where to answer', () => {
    render(<NowPanel now={{ balance: null, nextDue: null, highlight: { type: 'incomplete', questions: ['Qual é o saldo de Nubank?'] } }} settlement={null} paymentMethods={[]} categories={[]} />);
    expect(screen.getByText('Qual é o saldo de Nubank?')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Completar meus dados' })).toHaveAttribute('href', '/first-run');
  });
});
