// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => undefined }) }));
import { OndeEstaODinheiro } from '@/componentes/reserva/onde-esta-o-dinheiro';
import { InformarSaldo } from '@/componentes/reserva/informar-saldo';
import type { Reserva } from '@/server/casos-de-uso/obter-reserva';

beforeEach(() => vi.stubGlobal('crypto', { randomUUID: () => 'chave-1' }));

const reserva: Reserva = {
  contas: [{ id: 'cc', nome: 'Conta corrente', tipo: 'corrente', saldo: 191800 as never, entraNoCaixa: true }, { id: 'res', nome: 'Reserva', tipo: 'reserva', saldo: null, entraNoCaixa: false }],
  totalDaReserva: 0 as never, efeitoDaReserva: { naPosicao: 0 as never, noCaixa: 0 as never }, posicaoAtual: null, caixaAtual: null, metas: [], mesesCobertos: 0,
};

describe('OndeEstaODinheiro', () => {
  it('mostra os saldos do core e o que cada conta alimenta', () => {
    render(<OndeEstaODinheiro reserva={reserva} />);
    expect(screen.getByText('R$ 1.918,00')).toBeInTheDocument();
    expect(screen.getByText('Sem saldo informado')).toBeInTheDocument();
    expect(screen.getByText('Entra só na posição, não no caixa.')).toBeInTheDocument();
  });
  it('o saldo de cada conta se atualiza num bloco recolhido "Atualizar saldo"', () => {
    const { container } = render(<OndeEstaODinheiro reserva={reserva} />);
    expect(screen.getAllByText('Atualizar saldo')).toHaveLength(2);
    expect(container.querySelectorAll('details form')).toHaveLength(2);
  });
  it('traz o texto fixo de não recomendação', () => {
    render(<OndeEstaODinheiro reserva={reserva} />);
    expect(screen.getByText('O app acompanha o que você tem e quanto rendeu. Ele não indica onde investir.')).toBeInTheDocument();
  });
  it('"Lançar investimento" fica desabilitado, com "em breve"', () => {
    render(<OndeEstaODinheiro reserva={reserva} />);
    expect(screen.getByRole('button', { name: 'Lançar investimento (em breve)' })).toBeDisabled();
  });
});

describe('InformarSaldo', () => {
  it('envia o saldo como texto para a rota de cadastros', async () => {
    const enviar = vi.fn(async () => new Response(JSON.stringify({ id: 'x' }), { status: 201 }));
    const aoMudar = vi.fn();
    const user = userEvent.setup();
    render(<InformarSaldo contaId="res" nomeDaConta="Reserva" enviar={enviar as never} aoMudar={aoMudar} />);
    await user.type(screen.getByLabelText('Saldo de hoje de Reserva'), '1.000');
    await user.click(screen.getByRole('button', { name: 'Informar saldo' }));
    const [url, init] = enviar.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/cadastros/saldos');
    expect(JSON.parse(init.body as string)).toEqual({ idempotency_key: 'chave-1', conta_id: 'res', valor_texto: '1.000', negativo: false });
    expect(await screen.findByRole('status')).toHaveTextContent('Saldo atualizado.');
    expect(aoMudar).toHaveBeenCalled();
  });
  it('mostra erro amigável', async () => {
    const enviar = vi.fn(async () => new Response(JSON.stringify({ erro: { mensagem: 'Não entendi esse valor.' } }), { status: 422 }));
    const user = userEvent.setup();
    render(<InformarSaldo contaId="res" nomeDaConta="Reserva" enviar={enviar as never} />);
    await user.type(screen.getByLabelText('Saldo de hoje de Reserva'), 'abc');
    await user.click(screen.getByRole('button', { name: 'Informar saldo' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não entendi esse valor.');
  });
});
