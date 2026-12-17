// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ExcluirConta } from '@/componentes/ajustes/excluir-conta';
import type { Autenticador } from '@/cliente/autenticador';

const autenticador = (): Autenticador => ({ enviarCodigo: vi.fn(async () => ({ ok: true as const })), verificarCodigo: vi.fn(async () => ({ ok: true as const })) });
const json = (status: number, corpo: unknown) => new Response(JSON.stringify(corpo), { status });

describe('ExcluirConta', () => {
  it('só libera o envio do código depois de digitar "excluir"', async () => {
    const user = userEvent.setup();
    render(<ExcluirConta email="a@b.com" autenticador={autenticador()} />);
    expect(screen.getByRole('button', { name: 'Enviar código para meu e-mail' })).toBeDisabled();
    await user.type(screen.getByLabelText(/Digite "excluir"/), 'Excluir');
    expect(screen.getByRole('button', { name: 'Enviar código para meu e-mail' })).toBeEnabled();
  });

  it('fluxo completo: pede o código ao e-mail da conta, confirma com 6 dígitos e sai', async () => {
    const aut = autenticador();
    const enviar = vi.fn<typeof fetch>(async () => json(200, { ok: true }));
    const aoExcluir = vi.fn();
    const user = userEvent.setup();
    render(<ExcluirConta email="a@b.com" autenticador={aut} enviar={enviar} aoExcluir={aoExcluir} />);
    await user.type(screen.getByLabelText(/Digite "excluir"/), 'excluir');
    await user.click(screen.getByRole('button', { name: 'Enviar código para meu e-mail' }));
    expect(aut.enviarCodigo).toHaveBeenCalledWith('a@b.com');
    const campo = await screen.findByLabelText(/Código de 6 dígitos/);
    expect(screen.getByRole('button', { name: 'Excluir tudo e sair' })).toBeDisabled();
    await user.type(campo, '12a3456');
    expect(campo).toHaveValue('123456');
    await user.click(screen.getByRole('button', { name: 'Excluir tudo e sair' }));
    const [url, init] = enviar.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/conta/excluir');
    expect(JSON.parse(init.body as string)).toEqual({ confirmacao: 'excluir', codigo: '123456' });
    expect(aoExcluir).toHaveBeenCalled();
  });

  it('código errado mostra o aviso e não sai', async () => {
    const aoExcluir = vi.fn();
    const user = userEvent.setup();
    render(<ExcluirConta email="a@b.com" autenticador={autenticador()} aoExcluir={aoExcluir} enviar={vi.fn(async () => json(403, { erro: { mensagem: 'Esse código não confere ou já venceu. Peça um novo.' } }))} />);
    await user.type(screen.getByLabelText(/Digite "excluir"/), 'excluir');
    await user.click(screen.getByRole('button', { name: 'Enviar código para meu e-mail' }));
    await user.type(await screen.findByLabelText(/Código de 6 dígitos/), '000000');
    await user.click(screen.getByRole('button', { name: 'Excluir tudo e sair' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('não confere');
    expect(aoExcluir).not.toHaveBeenCalled();
  });

  it('falha ao enviar o código aparece como alerta', async () => {
    const aut: Autenticador = { enviarCodigo: async () => ({ ok: false, mensagem: 'Não deu para enviar o código agora.' }), verificarCodigo: async () => ({ ok: true }) };
    const user = userEvent.setup();
    render(<ExcluirConta email="a@b.com" autenticador={aut} />);
    await user.type(screen.getByLabelText(/Digite "excluir"/), 'excluir');
    await user.click(screen.getByRole('button', { name: 'Enviar código para meu e-mail' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não deu para enviar');
  });
});
