// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { ProposalCard } from '@/components/chat/proposal-card';
import type { ProposalCardInfo } from '@/components/chat/proposal-card';

const paymentMethods = [{ id: 'c1', name: 'Conta Itaú', type: 'account' as const }];
const correction = {
  type: 'expense' as const, amountText: '84,90', description: 'Mercado', dateText: '05/01/2027', paymentMethodId: 'c1', installmentsText: '', interestText: '',
  category: 'mercado' as const, linkId: 'b1', nicknameCounterpart: null,
};
const card = (over: Partial<ProposalCardInfo> = {}): ProposalCardInfo => ({
  id: 'p1', status: 'pending', transactionId: null, description: 'Mercado', amount: 'R$ 84,90', installments: 1, date: '05/01/2027', paymentMethod: 'Conta Itaú', correction, ...over,
});
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

beforeEach(() => {
  vi.stubGlobal('crypto', { randomUUID: () => 'chave-1' });
});

describe('CartaoProposta', () => {
  it('parcelado: o valor grande diz em quantas vezes', () => {
    render(<ProposalCard card={card({ amount: 'R$ 1.800,00', installments: 10 })} />);
    expect(screen.getByText('R$ 1.800,00 em 10x')).toBeInTheDocument();
  });

  it('without an amount: warns that the amount is missing and does not let it confirm', () => {
    render(<ProposalCard card={card({ amount: null })} />);
    expect(screen.getByText('Falta o valor.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Está certo' })).toBeDisabled();
  });

  it('shows description, amount, date and payment method with the three paths', () => {
    render(<ProposalCard card={card()} />);
    expect(screen.getByText('Mercado')).toBeInTheDocument();
    expect(screen.getByText('R$ 84,90')).toBeInTheDocument();
    expect(screen.getByText('05/01/2027 · Conta Itaú')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Está certo' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Corrigir' })).toBeEnabled();
  });

  it('"Está certo" confirms with Idempotency-Key and then offers Undo', async () => {
    const send = vi.fn<typeof fetch>(async () => json(201, { transaction_id: 'L1' }));
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<ProposalCard card={card()} send={send} onChange={onChange} />);
    await user.click(screen.getByRole('button', { name: 'Está certo' }));
    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/proposals/p1/confirm');
    expect((init.headers as Record<string, string>)['Idempotency-Key']).toBe('chave-1');
    expect(await screen.findByText('Anotado.')).toBeInTheDocument();
    expect(onChange).toHaveBeenCalled();

    send.mockResolvedValueOnce(json(200, { ok: true }));
    await user.click(screen.getByRole('button', { name: 'Desfazer' }));
    expect(send.mock.calls[1]?.[0]).toBe('/api/transactions/L1/undo');
    expect(await screen.findByText(/Desfeito/)).toBeInTheDocument();
  });

  it('"Corrigir" opens the form filled in, and saving replaces the proposal', async () => {
    const send = vi.fn<typeof fetch>(async () => json(201, { transaction_id: 'L1', summary: 'R$ 94,90 · Mercado · hoje · Conta Itaú', effects: [] }));
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<ProposalCard card={card()} paymentMethods={paymentMethods} send={send} onChange={onChange} />);
    await user.click(screen.getByRole('button', { name: 'Corrigir' }));
    expect(screen.queryByRole('button', { name: 'Está certo' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('O que foi')).toHaveValue('Mercado');
    expect(screen.getByLabelText('Conta ou cartão')).toHaveValue('c1');
    expect(screen.getByLabelText('Quando (opcional)')).toHaveValue('05/01/2027');
    const amount = screen.getByLabelText('Valor');
    expect(amount).toHaveValue('84,90');
    await user.clear(amount);
    await user.type(amount, '94,90');
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/transactions');
    expect(JSON.parse(init.body as string)).toMatchObject({ replaces_proposal_id: 'p1', amount_text: '94,90', category: 'mercado', link_id: 'b1' });
    expect(await screen.findByText('R$ 94,90 · Mercado · hoje · Conta Itaú')).toBeInTheDocument();
    expect(screen.queryByText('R$ 84,90')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Desfazer' })).toBeInTheDocument();
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('"Voltar" closes the correction without sending anything', async () => {
    const send = vi.fn<typeof fetch>();
    const user = userEvent.setup();
    render(<ProposalCard card={card()} paymentMethods={paymentMethods} send={send} />);
    await user.click(screen.getByRole('button', { name: 'Corrigir' }));
    await user.click(screen.getByRole('button', { name: 'Voltar' }));
    expect(screen.getByRole('button', { name: 'Está certo' })).toBeEnabled();
    expect(send).not.toHaveBeenCalled();
  });

  it('what the form cannot represent (transfer, debt payment) is corrected by message', async () => {
    const user = userEvent.setup();
    render(<ProposalCard card={card({ correction: null })} paymentMethods={paymentMethods} />);
    await user.click(screen.getByRole('button', { name: 'Corrigir' }));
    expect(screen.getByText(/Escreva na conversa o que está errado/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Valor')).not.toBeInTheDocument();
  });

  it('a discarded proposal says why it is gone', () => {
    render(<ProposalCard card={card({ status: 'discarded' })} />);
    expect(screen.getByText('Você corrigiu ou descartou essa proposta.')).toBeInTheDocument();
  });

  it('likely duplicate asks for extra confirmation', async () => {
    const send = vi.fn<typeof fetch>(async () => json(409, { error: { message: 'x' }, suspicions: ['Mercado 84,90 em 05/01.'] }));
    const user = userEvent.setup();
    render(<ProposalCard card={card()} send={send} />);
    await user.click(screen.getByRole('button', { name: 'Está certo' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Parece que isso já foi lançado');
    send.mockResolvedValueOnce(json(201, { transaction_id: 'L2' }));
    await user.click(screen.getByRole('button', { name: 'Lançar mesmo assim' }));
    expect(JSON.parse((send.mock.calls[1]?.[1] as RequestInit).body as string)).toEqual({ confirm_anyway: true });
  });

  it('without an amount it cannot confirm; an already confirmed proposal shows Undo; an expired one is unavailable', () => {
    const a = render(<ProposalCard card={card({ amount: null })} />);
    expect(screen.getByRole('button', { name: 'Está certo' })).toBeDisabled();
    a.unmount();
    const b = render(<ProposalCard card={card({ status: 'confirmed', transactionId: 'L1' })} />);
    expect(screen.getByRole('button', { name: 'Desfazer' })).toBeInTheDocument();
    b.unmount();
    render(<ProposalCard card={card({ status: 'expired' })} />);
    expect(screen.getByText('Essa proposta não está mais disponível.')).toBeInTheDocument();
  });
});
