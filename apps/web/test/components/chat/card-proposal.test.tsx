// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { CardProposal } from '@/components/chat/card-proposal';
import type { CardData } from '@/components/chat/card-proposal';

const card = (about: Partial<CardData> = {}): CardData => ({
  id: 'p1', status: 'pending', entryId: null, description: 'Mercado', value: 'R$ 84,90', installments: 1, date: '05/01/2027', method: 'Conta Itaú', ...about,
});
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

beforeEach(() => {
  vi.stubGlobal('crypto', { randomUUID: () => 'key-1' });
});

describe('CardProposal', () => {
  it('installments: the big value says how many times', () => {
    render(<CardProposal card={card({ value: 'R$ 1.800,00', installments: 10 })} />);
    expect(screen.getByText('R$ 1.800,00 em 10x')).toBeInTheDocument();
  });

  it('without a value: warns that the value is missing and does not allow confirming', () => {
    render(<CardProposal card={card({ value: null })} />);
    expect(screen.getByText('Falta o valor.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Está certo' })).toBeDisabled();
  });

  it('shows description, value, date and method with the three paths', () => {
    render(<CardProposal card={card()} />);
    expect(screen.getByText('Mercado')).toBeInTheDocument();
    expect(screen.getByText('R$ 84,90')).toBeInTheDocument();
    expect(screen.getByText('05/01/2027 · Conta Itaú')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Está certo' })).toBeEnabled();
    expect(screen.getByRole('link', { name: 'Corrigir' })).toHaveAttribute('href', '/accounts');
  });

  it('"Está certo" confirms with Idempotency-Key and then offers Undo', async () => {
    const send = vi.fn<typeof fetch>(async () => json(201, { entry_id: 'L1' }));
    const toChange = vi.fn();
    const user = userEvent.setup();
    render(<CardProposal card={card()} send={send} toChange={toChange} />);
    await user.click(screen.getByRole('button', { name: 'Está certo' }));
    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/proposals/p1/confirm');
    expect((init.headers as Record<string, string>)['Idempotency-Key']).toBe('key-1');
    expect(await screen.findByText('Anotado.')).toBeInTheDocument();
    expect(toChange).toHaveBeenCalled();

    send.mockResolvedValueOnce(json(200, { ok: true }));
    await user.click(screen.getByRole('button', { name: 'Desfazer' }));
    expect(send.mock.calls[1]?.[0]).toBe('/api/entries/L1/undo');
    expect(await screen.findByText(/Desfeito/)).toBeInTheDocument();
  });

  it('a probable duplicate asks for extra confirmation', async () => {
    const send = vi.fn<typeof fetch>(async () => json(409, { error: { message: 'x' }, suspicious: ['Mercado 84,90 em 05/01.'] }));
    const user = userEvent.setup();
    render(<CardProposal card={card()} send={send} />);
    await user.click(screen.getByRole('button', { name: 'Está certo' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Parece que isso já foi lançado');
    send.mockResolvedValueOnce(json(201, { entry_id: 'L2' }));
    await user.click(screen.getByRole('button', { name: 'Lançar mesmo assim' }));
    expect(JSON.parse((send.mock.calls[1]?.[1] as RequestInit).body as string)).toEqual({ confirm_anyway: true });
  });

  it('without a value it does not allow confirming; an already confirmed proposal shows Undo; an expired one becomes unavailable', () => {
    const a = render(<CardProposal card={card({ value: null })} />);
    expect(screen.getByRole('button', { name: 'Está certo' })).toBeDisabled();
    a.unmount();
    const b = render(<CardProposal card={card({ status: 'confirmed', entryId: 'L1' })} />);
    expect(screen.getByRole('button', { name: 'Desfazer' })).toBeInTheDocument();
    b.unmount();
    render(<CardProposal card={card({ status: 'expired' })} />);
    expect(screen.getByText('Essa proposta não está mais disponível.')).toBeInTheDocument();
  });
});
