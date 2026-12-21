// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FormularioEntrar } from '@/componentes/entrar/formulario-entrar';
import type { Autenticador } from '@/cliente/autenticador';

function autenticadorFalso(sobre: Partial<Autenticador> = {}): Autenticador {
  return {
    enviarCodigo: vi.fn(async () => ({ ok: true as const })),
    verificarCodigo: vi.fn(async () => ({ ok: true as const })),
    ...sobre,
  };
}

async function irParaOCodigo(auth: Autenticador, onSucesso = vi.fn()) {
  const user = userEvent.setup();
  render(<FormularioEntrar autenticador={auth} onSucesso={onSucesso} />);
  await user.type(screen.getByLabelText('Seu e-mail'), 'pessoa@exemplo.com');
  await user.click(screen.getByRole('button', { name: 'Enviar código' }));
  return { user, onSucesso };
}

describe('FormularioEntrar', () => {
  it('cada etapa tem seu título', async () => {
    const auth = autenticadorFalso();
    const user = userEvent.setup();
    render(<FormularioEntrar autenticador={auth} onSucesso={vi.fn()} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Comece seu mapa' })).toBeInTheDocument();
    await user.type(screen.getByLabelText('Seu e-mail'), 'pessoa@exemplo.com');
    await user.click(screen.getByRole('button', { name: 'Enviar código' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Confira seu e-mail' })).toBeInTheDocument();
  });

  it('"Usar outro e-mail" volta para a etapa do e-mail', async () => {
    const auth = autenticadorFalso();
    const { user } = await irParaOCodigo(auth);
    await user.click(await screen.findByRole('button', { name: 'Usar outro e-mail' }));
    expect(screen.getByLabelText('Seu e-mail')).toBeInTheDocument();
  });

  it('começa pedindo o e-mail e envia o código', async () => {
    const auth = autenticadorFalso();
    await irParaOCodigo(auth);
    expect(auth.enviarCodigo).toHaveBeenCalledWith('pessoa@exemplo.com');
    expect(await screen.findByLabelText('Código de 6 números')).toBeInTheDocument();
  });

  it('e-mail inválido não chama o servidor', async () => {
    const auth = autenticadorFalso();
    const user = userEvent.setup();
    render(<FormularioEntrar autenticador={auth} onSucesso={vi.fn()} />);
    await user.type(screen.getByLabelText('Seu e-mail'), 'sem-arroba');
    await user.click(screen.getByRole('button', { name: 'Enviar código' }));
    expect(auth.enviarCodigo).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Confira o e-mail');
  });

  it('valida o formato do código (6 dígitos) ANTES de enviar', async () => {
    const auth = autenticadorFalso();
    const { user } = await irParaOCodigo(auth);
    await user.type(await screen.findByLabelText('Código de 6 números'), '123');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(auth.verificarCodigo).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('O código tem 6 números.');
  });

  it('código com 6 dígitos é enviado e leva ao app', async () => {
    const auth = autenticadorFalso();
    const { user, onSucesso } = await irParaOCodigo(auth);
    await user.type(await screen.findByLabelText('Código de 6 números'), '123456');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(auth.verificarCodigo).toHaveBeenCalledWith('pessoa@exemplo.com', '123456');
    expect(onSucesso).toHaveBeenCalledTimes(1);
  });

  it('código errado mostra a mensagem do servidor e não entra', async () => {
    const auth = autenticadorFalso({ verificarCodigo: vi.fn(async () => ({ ok: false as const, mensagem: 'Esse código não confere ou venceu.' })) });
    const { user, onSucesso } = await irParaOCodigo(auth);
    await user.type(await screen.findByLabelText('Código de 6 números'), '000000');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Esse código não confere ou venceu.');
    expect(onSucesso).not.toHaveBeenCalled();
  });

  it('falha ao enviar o código mostra o erro e permanece no e-mail', async () => {
    const auth = autenticadorFalso({ enviarCodigo: vi.fn(async () => ({ ok: false as const, mensagem: 'Não deu para enviar agora.' })) });
    await irParaOCodigo(auth);
    expect(await screen.findByRole('alert')).toHaveTextContent('Não deu para enviar agora.');
    expect(screen.queryByLabelText('Código de 6 números')).not.toBeInTheDocument();
  });
});
