// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { cents, civilDate } from '@dape/core';
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { Consent } from '@/app/(app)/chat/consent';
import { RegistryForm } from '@/components/accounts/registry-form';
import { TransactionForm } from '@/components/accounts/transaction-form';
import { ProposalCard } from '@/components/chat/proposal-card';
import { reviewBatch } from '../fixtures/review-batch';
import { BatchReview } from '@/components/documents/batch-review';
import { DocumentSubmission } from '@/components/documents/document-upload';
import { FileSelector } from '@/components/documents/file-selector';
import { MonthSettlementCard } from '@/components/settlement/month-settlement-card';
import { ReportBalance } from '@/components/money-screen/report-balance';
import { DeleteProfile } from '@/components/settings/delete-profile';

const offline = vi.fn(async () => { throw new TypeError('Failed to fetch'); }) as never;
const paymentMethods = [{ id: 'c1', name: 'Conta Itaú', type: 'account' as const }];
const MESSAGE = /Sem conexão/;
const photo = () => {
  const f = new File([new Uint8Array([1, 2])], 'f.png', { type: 'image/png' });
  Object.defineProperty(f, 'arrayBuffer', { value: async () => new Uint8Array([1, 2]).buffer });
  return f;
};

beforeEach(() => vi.stubGlobal('crypto', { randomUUID: () => 'chave-1' }));

describe('without a connection, every writer says so and can be tried again', () => {
  it('transaction form keeps what was typed', async () => {
    const user = userEvent.setup();
    render(<TransactionForm paymentMethods={paymentMethods} send={offline} />);
    await user.type(screen.getByLabelText('Valor'), '10');
    await user.type(screen.getByLabelText('O que foi'), 'Pão');
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(MESSAGE);
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeEnabled();
    expect(screen.getByLabelText('O que foi')).toHaveValue('Pão');
  });

  it('registry form', async () => {
    const user = userEvent.setup();
    render(<RegistryForm type="accounts" send={offline} />);
    await user.click(screen.getByRole('button', { name: 'Salvar conta' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(MESSAGE);
    expect(screen.getByRole('button', { name: 'Salvar conta' })).toBeEnabled();
  });

  it('balance form', async () => {
    const user = userEvent.setup();
    render(<ReportBalance accountId="c1" accountName="Itaú" send={offline} />);
    await user.type(screen.getByLabelText(/Saldo de hoje/), '10');
    await user.click(screen.getByRole('button', { name: 'Informar saldo' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(MESSAGE);
    expect(screen.getByRole('button', { name: 'Informar saldo' })).toBeEnabled();
  });

  it('month settlement keeps what was checked', async () => {
    const user = userEvent.setup();
    const day = civilDate('2027-01-05');
    const settlement = { balanceDate: day, accountId: 'c1', needsAnswer: true, outdatedBalances: [], items: [{ id: 'b', type: 'bill' as const, description: 'Luz', amount: cents(100), date: day, settledOn: day, accountId: 'cc' }] };
    render(<MonthSettlementCard settlement={settlement} send={offline} onChange={vi.fn()} />);
    await user.click(screen.getByRole('checkbox', { name: /Luz/ }));
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(MESSAGE);
    expect(screen.getByRole('checkbox', { name: /Luz/ })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeEnabled();
  });

  it('proposal card, confirming and undoing', async () => {
    const card = { id: 'p1', status: 'pending' as const, transactionId: null, description: 'Mercado', amount: 'R$ 84,90', installments: 1, date: null, paymentMethod: null, category: null, counterpart: null, isToday: false, preview: null, balanceNote: null, correction: null };
    const user = userEvent.setup();
    const pending = render(<ProposalCard card={card} send={offline} />);
    await user.click(screen.getByRole('button', { name: 'Está certo' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(MESSAGE);
    expect(screen.getByRole('button', { name: 'Está certo' })).toBeEnabled();
    pending.unmount();
    render(<ProposalCard card={{ ...card, status: 'confirmed', transactionId: 'L1' }} send={offline} />);
    await user.click(screen.getByRole('button', { name: 'Desfazer' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(MESSAGE);
    expect(screen.getByRole('button', { name: 'Desfazer' })).toBeEnabled();
  });

  it('file upload', async () => {
    const user = userEvent.setup();
    render(<FileSelector send={offline} />);
    await user.upload(screen.getByLabelText('Escolha uma foto, um PDF ou uma planilha'), photo());
    expect(await screen.findByText(MESSAGE)).toBeInTheDocument();
    expect(screen.getByLabelText('Escolha uma foto, um PDF ou uma planilha')).toBeEnabled();
  });

  it('document reading', async () => {
    const send = vi.fn(async (url: string) => {
      if (url === '/api/documents') return new Response('{"document_id":"d1"}', { status: 201 });
      throw new TypeError('Failed to fetch');
    });
    const user = userEvent.setup();
    render(<DocumentSubmission paymentMethods={paymentMethods} send={send as never} />);
    await user.upload(screen.getByLabelText('Escolha uma foto, um PDF ou uma planilha'), photo());
    await user.click(await screen.findByRole('button', { name: 'Ler o documento' }));
    expect(await screen.findByText(MESSAGE)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ler o documento' })).toBeEnabled();
  });

  it('batch review', async () => {
    const user = userEvent.setup();
    render(<BatchReview batch={reviewBatch({ items: [] })} send={offline} />);
    await user.click(screen.getByRole('button', { name: 'Descartar todos' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(MESSAGE);
    expect(screen.getByRole('button', { name: 'Descartar todos' })).toBeEnabled();
  });

  it('AI consent', async () => {
    const user = userEvent.setup();
    render(<Consent terms="t" version="v1" send={offline} />);
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Aceitar e continuar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(MESSAGE);
    expect(screen.getByRole('button', { name: 'Aceitar e continuar' })).toBeEnabled();
  });

  it('account deletion', async () => {
    const authenticator = { signOut: async () => undefined, sendCode: async () => ({ ok: true as const }), verifyCode: async () => ({ ok: true as const }) };
    const user = userEvent.setup();
    render(<DeleteProfile email="a@b.com" authenticator={authenticator} send={offline} onDelete={vi.fn()} />);
    await user.type(screen.getByLabelText(/Digite "excluir"/), 'excluir');
    await user.click(screen.getByRole('button', { name: 'Enviar código para meu e-mail' }));
    await user.type(await screen.findByLabelText(/Código de 6 dígitos/), '123456');
    await user.click(screen.getByRole('button', { name: 'Excluir tudo e sair' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(MESSAGE);
    expect(screen.getByRole('button', { name: 'Excluir tudo e sair' })).toBeEnabled();
  });
});
