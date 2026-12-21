// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { ConversaCliente } from '@/componentes/conversa/conversa-cliente';

const meios = [{ id: 'c1', nome: 'Conta Itaú', tipo: 'conta' as const }];
const ndjson = (...linhas: unknown[]) => new Response(linhas.map((l) => JSON.stringify(l)).join('\n') + '\n', { status: 200 });

describe('ConversaCliente', () => {
  it('envia o texto para /api/chat, lê a última linha do NDJSON e recarrega do banco', async () => {
    const enviar = vi.fn(async () => ndjson({ tipo: 'processando' }, { tipo: 'resposta', texto: 'Anotei.', propostaIds: ['p1'], mensagemDoUsuarioId: 'm1' }));
    const user = userEvent.setup();
    refresh.mockClear();
    render(<ConversaCliente mensagens={[]} meios={meios} enviar={enviar as never} />);
    await user.type(screen.getByLabelText('Mensagem'), 'mercado 84,90');
    await user.click(screen.getByRole('button', { name: 'Enviar' }));
    const [url, init] = enviar.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/chat');
    expect(JSON.parse(init.body as string)).toEqual({ texto: 'mercado 84,90' });
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('falha de IA mostra o aviso e o formulário manual preenchido com o texto original', async () => {
    const enviar = vi.fn(async () => ndjson({ tipo: 'processando' }, { tipo: 'falha', motivo: 'tempo_esgotado', texto: 'A resposta demorou demais.', formulario: { descricao: 'mercado 84,90' } }));
    const user = userEvent.setup();
    render(<ConversaCliente mensagens={[]} meios={meios} enviar={enviar as never} />);
    await user.type(screen.getByLabelText('Mensagem'), 'mercado 84,90');
    await user.click(screen.getByRole('button', { name: 'Enviar' }));
    expect(await screen.findByText('A resposta demorou demais.')).toBeInTheDocument();
    expect(screen.getByLabelText('O que foi')).toHaveValue('mercado 84,90');
  });

  it('erro de rede também cai no formulário manual', async () => {
    const enviar = vi.fn(async () => {
      throw new Error('offline');
    });
    const user = userEvent.setup();
    render(<ConversaCliente mensagens={[]} meios={meios} enviar={enviar as never} />);
    await user.type(screen.getByLabelText('Mensagem'), 'gasolina 200');
    await user.click(screen.getByRole('button', { name: 'Enviar' }));
    expect(await screen.findByLabelText('O que foi')).toHaveValue('gasolina 200');
  });

  it('erro HTTP (sessão/corpo) aparece como alerta', async () => {
    const enviar = vi.fn(async () => new Response(JSON.stringify({ erro: { mensagem: 'Entre de novo para continuar.' } }), { status: 401 }));
    const user = userEvent.setup();
    render(<ConversaCliente mensagens={[]} meios={meios} enviar={enviar as never} />);
    await user.type(screen.getByLabelText('Mensagem'), 'oi');
    await user.click(screen.getByRole('button', { name: 'Enviar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Entre de novo');
  });
  it('o clipe abre e fecha o painel de foto ou PDF', async () => {
    const user = userEvent.setup();
    render(<ConversaCliente mensagens={[]} meios={meios} anexo={<p>painel de anexo</p>} />);
    expect(screen.queryByText('painel de anexo')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Enviar foto ou PDF' }));
    expect(screen.getByText('painel de anexo')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Enviar foto ou PDF' }));
    expect(screen.queryByText('painel de anexo')).toBeNull();
  });
});
