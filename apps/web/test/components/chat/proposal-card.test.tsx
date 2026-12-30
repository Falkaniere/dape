// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { civilDate } from '@dape/core';
import { reais } from '../../fixtures/now-snapshot';
import { ProposalCard } from '@/components/chat/proposal-card';
import type { ProposalCardInfo } from '@/components/chat/proposal-card';

const paymentMethods = [{ id: 'c1', name: 'Conta Itaú', type: 'account' as const }];
const correction = {
  type: 'expense' as const, amountText: '84,90', description: 'Mercado', dateText: '05/01/2027', paymentMethodId: 'c1', installmentsText: '', interestText: '',
  category: 'mercado' as const, linkId: 'b1', nicknameCounterpart: null, unread: [],
};
const card = (over: Partial<ProposalCardInfo> = {}): ProposalCardInfo => ({
  id: 'p1', status: 'pending', transactionId: null, description: 'Mercado', amount: 'R$ 84,90', installments: 1, date: civilDate('2027-01-05'), isToday: false, paymentMethod: { name: 'Conta Itaú', type: 'account' },
  category: 'mercado', counterpart: null, preview: null, balanceNote: null, correction, ...over,
});
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

beforeEach(() => {
  vi.stubGlobal('crypto', { randomUUID: () => 'chave-1' });
});

describe('CartaoProposta', () => {
  const row = (label: string) => screen.queryByText(label, { selector: 'dt' })?.nextElementSibling ?? null;
  const preview = { dueAt: civilDate('2027-02-05'), installment: reais(84.9), fits: { before: reais(323), after: reais(238.1) }, overCeiling: [{ category: 'mercado', amount: reais(164.9) }] };

  it('the expense of the approved screen: statement, what fits afterwards and the category above its ceiling', async () => {
    render(<ProposalCard card={card({ isToday: true, paymentMethod: { name: 'Cartão principal', type: 'card' }, preview })} />);
    expect(screen.getByText('Ainda não anotado')).toBeInTheDocument();
    expect(row('Cartão')).toHaveTextContent('Cartão principal');
    expect(row('Fatura')).toHaveTextContent('Entra na que vence em 5 de fevereiro');
    expect(row('Quando')).toBeNull();
    expect(row('O que foi')).toBeNull();
    expect(screen.getByText('Depois disso, cabem R$ 238,10')).toBeInTheDocument();
    expect(screen.getByText('Mercado fica R$ 164,90 acima do teto.')).toBeInTheDocument();
    await userEvent.setup().selectOptions(screen.getByRole('combobox', { name: 'Categoria' }), 'Lazer');
    expect(screen.queryByText(/acima do teto/)).toBeNull();
    expect(row('O que foi')).toHaveTextContent('Mercado');
  });

  it('says when the balance will not move, before and after confirming', async () => {
    const send = vi.fn<typeof fetch>(async () => json(201, { transaction_id: 'L1' }));
    render(<ProposalCard card={card({ balanceNote: 'O saldo fica como está.' })} send={send} />);
    expect(screen.getByText('O saldo fica como está.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Está certo' }));
    expect(await screen.findByText('Anotado.')).toBeInTheDocument();
    expect(screen.getByText('O saldo fica como está.')).toBeInTheDocument();
  });

  it('in installments: the total is the big number and each installment has its row', () => {
    render(<ProposalCard card={card({ amount: 'R$ 1.800,00', installments: 10, preview: { ...preview, installment: reais(180), overCeiling: [] } })} />);
    expect(screen.getByText('R$ 1.800')).toBeInTheDocument();
    expect(row('Parcelas')).toHaveTextContent('10x de R$ 180');
    expect(row('Fatura')).toHaveTextContent('Começa na que vence em 5 de fevereiro');
  });

  it('a purchase for someone else says it is not the user\'s spending', () => {
    render(<ProposalCard card={card({ counterpart: 'Bia' })} />);
    expect(row('De quem é')).toHaveTextContent('Bia. Não entra nos seus gastos.');
  });

  it('without an amount: warns that the amount is missing and does not let it confirm', () => {
    render(<ProposalCard card={card({ amount: null })} />);
    expect(screen.getByText('Falta o valor.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Está certo' })).toBeDisabled();
  });

  it('shows amount, date and payment method with the two paths', () => {
    render(<ProposalCard card={card()} />);
    expect(row('O que foi')).toBeNull();
    expect(screen.getByText('R$ 84,90')).toBeInTheDocument();
    expect(row('Quando')).toHaveTextContent('5 de janeiro');
    expect(row('Conta')).toHaveTextContent('Conta Itaú');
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

  it('the category can be changed before confirming, and goes along only when changed', async () => {
    const send = vi.fn<typeof fetch>(async () => json(201, { transaction_id: 'L1' }));
    const user = userEvent.setup();
    render(<ProposalCard card={card()} send={send} />);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Categoria' }), 'Comer fora');
    await user.click(screen.getByRole('button', { name: 'Está certo' }));
    expect(JSON.parse((send.mock.calls[0]?.[1] as RequestInit).body as string)).toEqual({ confirm_anyway: false, category: 'restaurantes' });
    expect(await screen.findByText('Anotado.')).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Categoria' })).toBeNull();
    expect(screen.getByText('Comer fora')).toBeInTheDocument();
  });

  it('the changed category follows into the correction form', async () => {
    const send = vi.fn<typeof fetch>(async () => json(201, { transaction_id: 'L1', summary: 'ok', effects: [] }));
    const user = userEvent.setup();
    render(<ProposalCard card={card()} paymentMethods={paymentMethods} send={send} />);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Categoria' }), 'Lazer');
    await user.click(screen.getByRole('button', { name: 'Corrigir' }));
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(JSON.parse((send.mock.calls[0]?.[1] as RequestInit).body as string)).toMatchObject({ category: 'lazer' });
  });

  it('only expenses have a category', () => {
    render(<ProposalCard card={card({ correction: { ...correction, type: 'income' as never } })} />);
    expect(screen.queryByRole('combobox', { name: 'Categoria' })).toBeNull();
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

  it('something already registered (409) is asked on the card, and the answer confirms it', async () => {
    const match = { kind: 'income', id: 'salary', name: 'Salário', reference_month: '2027-02', amount: 300000, due_at: '2027-02-05' };
    const send = vi.fn<typeof fetch>(async () => json(409, { error: { message: 'x' }, matches: [match] }));
    const user = userEvent.setup();
    render(<ProposalCard card={card()} send={send} />);
    await user.click(screen.getByRole('button', { name: 'Está certo' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Você já cadastrou a renda Salário');
    expect(screen.queryByRole('button', { name: 'Está certo' })).toBeNull();
    send.mockResolvedValueOnce(json(201, { transaction_id: 'L2' }));
    await user.click(screen.getByRole('button', { name: 'Não, é outra entrada' }));
    expect(JSON.parse((send.mock.calls[1]?.[1] as RequestInit).body as string)).toEqual({ confirm_anyway: false, registry: 'apart' });
    expect(await screen.findByText('Anotado.')).toBeInTheDocument();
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

  const open = async (over: Partial<typeof correction> | Record<string, unknown> = {}, send = vi.fn<typeof fetch>(async () => json(201, { transaction_id: 'L1', summary: 'ok', effects: [] }))) => {
    const user = userEvent.setup();
    render(<ProposalCard card={card({ correction: { ...correction, ...over } as never })} paymentMethods={paymentMethods} send={send} />);
    await user.click(screen.getByRole('button', { name: 'Corrigir' }));
    return { user, send };
  };
  const sent = (send: ReturnType<typeof vi.fn<typeof fetch>>) => JSON.parse(send.mock.calls[0]?.[1]?.body as string) as Record<string, unknown>;

  it('a text the app could not read is asked for instead of becoming a default', async () => {
    const { user, send } = await open({ dateText: '', unread: ['date', 'installments'] });
    expect(screen.getByLabelText('Quando')).toBeRequired();
    expect(screen.getByLabelText('Parcelas')).toBeRequired();
    expect(screen.getByLabelText('Juros (opcional)')).not.toBeRequired();
    expect(screen.getAllByText('Não entendi na mensagem. Preencha para salvar.')).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(send).not.toHaveBeenCalled();
  });

  it('changing the type drops the category, link and person of the original', async () => {
    const { user, send } = await open({ nicknameCounterpart: 'Bia' });
    await user.selectOptions(screen.getByLabelText('Tipo'), 'income');
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(sent(send)).toMatchObject({ type: 'income', category: null, link_id: null, nickname_counterpart: null });
  });

  it('the link and the person that go along are visible and can be removed', async () => {
    const { user, send } = await open({ nicknameCounterpart: 'Bia' });
    await user.click(screen.getByRole('checkbox', { name: 'Manter ligado ao cadastro' }));
    await user.click(screen.getByRole('checkbox', { name: 'Anotar que Bia te deve' }));
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(sent(send)).toMatchObject({ link_id: null, nickname_counterpart: null, category: 'mercado' });
  });

  it('a retry answered as repeated says the first attempt is the one that was saved', async () => {
    const send = vi.fn<typeof fetch>(async () => json(200, { transaction_id: 'L1', repeated: true }));
    const { user } = await open({}, send);
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText(/Já tinha sido salvo na primeira tentativa/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Desfazer' })).toBeInTheDocument();
  });

  it('keeps keyboard focus on the card when the correction opens, closes and saves', async () => {
    const { user } = await open();
    const article = screen.getByRole('article');
    expect(document.activeElement).not.toBe(document.body);
    expect(article).toContainElement(document.activeElement as HTMLElement);
    await user.click(screen.getByRole('button', { name: 'Voltar' }));
    expect(screen.getByRole('button', { name: 'Corrigir' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Corrigir' }));
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    await screen.findByText('Anotado.');
    expect(screen.getByRole('button', { name: 'Desfazer' })).toHaveFocus();
  });
});
