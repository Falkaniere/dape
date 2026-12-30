// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { useReportDocumentBusy } from '@/components/documents/document-busy';
const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { tvSimulation } from '../../fixtures/purchase-simulation';
import { ChatClient } from '@/components/chat/chat-client';

const paymentMethods = [{ id: 'c1', name: 'Conta Itaú', type: 'account' as const }];
const ndjson = (...lines: unknown[]) => new Response(lines.map((l) => JSON.stringify(l)).join('\n') + '\n', { status: 200 });

const scrollIntoView = vi.fn();
beforeEach(() => {
  scrollIntoView.mockReset();
  Element.prototype.scrollIntoView = scrollIntoView;
});

describe('ConversaCliente', () => {
  it('opens at the latest message and follows new ones', () => {
    const message = (id: string) => ({ id, role: 'user' as const, text: id, cards: [] });
    const { rerender } = render(<ChatClient messages={[message('m1')]} paymentMethods={paymentMethods} />);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    rerender(<ChatClient messages={[message('m1')]} paymentMethods={paymentMethods} />);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    rerender(<ChatClient messages={[message('m1'), message('m2')]} paymentMethods={paymentMethods} />);
    expect(scrollIntoView).toHaveBeenCalledTimes(2);
  });


  it('survives a browser whose scrollIntoView returns a promise (recent Chrome)', () => {
    scrollIntoView.mockImplementation(() => Promise.resolve());
    const message = (id: string) => ({ id, role: 'user' as const, text: id, cards: [] });
    const { rerender } = render(<ChatClient messages={[message('m1')]} paymentMethods={paymentMethods} />);
    rerender(<ChatClient messages={[message('m1'), message('m2')]} paymentMethods={paymentMethods} />);
    expect(screen.getByText('m2')).toBeInTheDocument();
  });

  it('opens with the question already written and says so until it is sent', async () => {
    const send = vi.fn(async () => ndjson({ type: 'response' }));
    render(<ChatClient messages={[]} paymentMethods={paymentMethods} send={send} draft={{ text: 'Como cubro R$ 407 em fevereiro?', note: 'A fatura passou R$ 407 do teto.' }} />);
    expect(screen.getByText('A fatura passou R$ 407 do teto.')).toBeInTheDocument();
    expect(send).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    expect(send).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('A fatura passou R$ 407 do teto.')).not.toBeInTheDocument();
  });

  it('sends the text to /api/chat, reads the last NDJSON line and reloads from the database', async () => {
    const send = vi.fn(async () => ndjson({ type: 'processing' }, { type: 'response', text: 'Anotei.', proposalIds: ['p1'], userMessageId: 'm1' }));
    const user = userEvent.setup();
    refresh.mockClear();
    render(<ChatClient messages={[]} paymentMethods={paymentMethods} send={send as never} />);
    await user.type(screen.getByLabelText('Mensagem'), 'mercado 84,90');
    await user.click(screen.getByRole('button', { name: 'Enviar' }));
    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/chat');
    expect(JSON.parse(init.body as string)).toEqual({ text: 'mercado 84,90' });
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('draws the comparison in the answer it belongs to, with what people usually ask next', async () => {
    const send = vi.fn(async () => ndjson({ type: 'response', text: 'Você sai depois.', proposalIds: [], userMessageId: 'm1', messageId: 'm2', simulations: [tvSimulation()] }));
    const user = userEvent.setup();
    const { rerender } = render(<ChatClient messages={[]} paymentMethods={paymentMethods} send={send as never} />);
    await user.type(screen.getByLabelText('Mensagem'), 'e se eu comprar uma TV?');
    await user.click(screen.getByRole('button', { name: 'Enviar' }));
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
    rerender(<ChatClient messages={[{ id: 'm2', role: 'assistant', text: 'Você sai depois.', cards: [] }]} paymentMethods={paymentMethods} send={send as never} />);
    expect(await screen.findByRole('table')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Outro valor' }));
    expect(screen.getByLabelText('Mensagem')).toHaveValue('E se custar ');
    await user.click(screen.getByRole('button', { name: 'Simular em 5x' }));
    expect(JSON.parse((send.mock.calls.at(-1) as unknown as [string, RequestInit])[1].body as string)).toEqual({ text: 'E em 5x?' });
  });

  it('AI failure shows the notice and the manual form pre-filled with the original text', async () => {
    const send = vi.fn(async () => ndjson({ type: 'processing' }, { type: 'failure', reason: 'timeout', text: 'A resposta demorou demais.', form: { description: 'mercado 84,90' } }));
    const user = userEvent.setup();
    render(<ChatClient messages={[]} paymentMethods={paymentMethods} send={send as never} />);
    await user.type(screen.getByLabelText('Mensagem'), 'mercado 84,90');
    await user.click(screen.getByRole('button', { name: 'Enviar' }));
    expect(await screen.findByText('A resposta demorou demais.')).toBeInTheDocument();
    expect(screen.getByLabelText('O que foi')).toHaveValue('mercado 84,90');
  });

  it('a network error also falls back to the manual form', async () => {
    const send = vi.fn(async () => {
      throw new Error('offline');
    });
    const user = userEvent.setup();
    render(<ChatClient messages={[]} paymentMethods={paymentMethods} send={send as never} />);
    await user.type(screen.getByLabelText('Mensagem'), 'gasolina 200');
    await user.click(screen.getByRole('button', { name: 'Enviar' }));
    expect(await screen.findByLabelText('O que foi')).toHaveValue('gasolina 200');
  });

  it('HTTP error (session/body) shows up as an alert', async () => {
    const send = vi.fn(async () => new Response(JSON.stringify({ error: { message: 'Entre de novo para continuar.' } }), { status: 401 }));
    const user = userEvent.setup();
    render(<ChatClient messages={[]} paymentMethods={paymentMethods} send={send as never} />);
    await user.type(screen.getByLabelText('Mensagem'), 'oi');
    await user.click(screen.getByRole('button', { name: 'Enviar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Entre de novo');
  });
  it('the paperclip shows and hides the panel without losing what is in it', async () => {
    const user = userEvent.setup();
    render(<ChatClient messages={[]} paymentMethods={paymentMethods} attachment={<input aria-label="painel de anexo" />} />);
    expect(screen.getByLabelText('painel de anexo')).not.toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Enviar foto, PDF ou planilha' }));
    await user.type(screen.getByLabelText('painel de anexo'), 'abc');
    await user.click(screen.getByRole('button', { name: 'Enviar foto, PDF ou planilha' }));
    expect(screen.getByLabelText('painel de anexo')).not.toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Enviar foto, PDF ou planilha' }));
    expect(screen.getByLabelText('painel de anexo')).toHaveValue('abc');
  });

  it('a document being read blocks the message field until it ends', async () => {
    function Reader() {
      const [busy, setBusy] = useState(false);
      useReportDocumentBusy(busy);
      return <button type="button" onClick={() => setBusy(!busy)}>ler</button>;
    }
    const user = userEvent.setup();
    render(<ChatClient messages={[]} paymentMethods={paymentMethods} attachment={<Reader />} />);
    await user.click(screen.getByRole('button', { name: 'Enviar foto, PDF ou planilha' }));
    await user.click(screen.getByRole('button', { name: 'ler' }));
    expect(screen.getByLabelText('Mensagem')).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'ler' }));
    expect(screen.getByLabelText('Mensagem')).toBeEnabled();
  });
});
