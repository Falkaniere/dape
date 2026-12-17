// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FormularioCadastro } from '@/componentes/contas/formulario-cadastro';

beforeEach(() => vi.stubGlobal('crypto', { randomUUID: () => 'chave-1' }));

describe('FormularioCadastro', () => {
  it('cartão: envia dias como números e a conta escolhida', async () => {
    const enviar = vi.fn(async () => new Response(JSON.stringify({ id: 'x' }), { status: 201 }));
    const user = userEvent.setup();
    render(<FormularioCadastro tipo="cartoes" contas={[{ id: 'c1', nome: 'Conta Itaú' }]} enviar={enviar as never} />);
    await user.type(screen.getByLabelText('Nome do cartão'), 'Itaú Visa');
    await user.type(screen.getByLabelText('Dia que a fatura fecha'), '3');
    await user.type(screen.getByLabelText('Dia que a fatura vence'), '10');
    await user.click(screen.getByRole('button', { name: 'Salvar cartão' }));
    const [url, init] = enviar.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/cadastros/cartoes');
    expect(JSON.parse(init.body as string)).toEqual({ idempotency_key: 'chave-1', nome: 'Itaú Visa', dia_fechamento: 3, dia_vencimento: 10, conta_pagamento_id: 'c1' });
    expect(await screen.findByRole('status')).toHaveTextContent('Salvo.');
  });
  it('mostra a mensagem amigável do servidor', async () => {
    const enviar = vi.fn(async () => new Response(JSON.stringify({ erro: { mensagem: 'O dia de fechamento precisa estar entre 1 e 31.' } }), { status: 422 }));
    const user = userEvent.setup();
    render(<FormularioCadastro tipo="cartoes" contas={[{ id: 'c1', nome: 'X' }]} enviar={enviar as never} />);
    await user.click(screen.getByRole('button', { name: 'Salvar cartão' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('entre 1 e 31');
  });
});
