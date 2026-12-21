// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { ChatClient } from '@/components/chat/chat-client';

const paymentMethods = [{ id: 'c1', name: 'Conta Itaú', type: 'account' as const }];
const ndjson = (...lines: unknown[]) => new Response(lines.map((l) => JSON.stringify(l)).join('\n') + '\n', { status: 200 });

describe('ConversaCliente', () => {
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
  it('o clipe abre e fecha o painel de foto ou PDF', async () => {
    const user = userEvent.setup();
    render(<ChatClient messages={[]} paymentMethods={paymentMethods} attachment={<p>painel de anexo</p>} />);
    expect(screen.queryByText('painel de anexo')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Enviar foto ou PDF' }));
    expect(screen.getByText('painel de anexo')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Enviar foto ou PDF' }));
    expect(screen.queryByText('painel de anexo')).toBeNull();
  });
});
