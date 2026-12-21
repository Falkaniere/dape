// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { centavos } from '@dape/core';
import { carregarGolden } from './golden';
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { PainelDoMapa } from '@/componentes/mapa/painel-do-mapa';

const g1 = carregarGolden('01-emprestimo-boleto.json');
const g2 = carregarGolden('02-cartao-ipva-rotativo.json');
const painel = (g = g1, gasto = 5000, enviar = vi.fn(async () => new Response('{}', { status: 200 }))) =>
  render(<PainelDoMapa snapshot={g.snapshot} hoje={g.hoje} gastoDiarioInicial={centavos(gasto)} estrategiaInicial="avalanche" enviar={enviar as never} />);

describe('PainelDoMapa', () => {
  it('golden 01: o cabeçalho mostra "fevereiro de 2027" e o gráfico tem 2+ degraus', () => {
    const { container } = painel();
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('fevereiro de 2027');
    expect(container.querySelectorAll('[data-degrau]').length).toBeGreaterThanOrEqual(2);
  });

  it('a bandeira do gráfico marca o mês de saída', () => {
    painel();
    expect(screen.getByText('Fevereiro')).toBeInTheDocument();
  });

  it('a tabela mês a mês tem título próprio', () => {
    painel();
    expect(screen.getByRole('heading', { level: 3, name: 'Mês a mês' })).toBeInTheDocument();
  });

  it('mover o controle deslizante recalcula no navegador e NÃO faz requisição', () => {
    const enviar = vi.fn(async () => new Response('{}'));
    painel(g1, 5000, enviar);
    fireEvent.change(screen.getByRole('slider'), { target: { value: '300' } });
    expect(screen.getByRole('heading', { level: 2 })).not.toHaveTextContent('fevereiro de 2027');
    expect(enviar).not.toHaveBeenCalled();
  });

  it('dívida que cresce: cabeçalho certo e nenhum mês de saída', () => {
    const g = { ...g2, snapshot: { ...g2.snapshot, rendas: [] } };
    painel(g, 3000);
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Com esse ritmo a dívida cresce');
    expect(screen.queryByText(/Você sai do buraco/)).not.toBeInTheDocument();
  });

  it('modo data: calcula o gasto máximo do core e o mostra', async () => {
    const user = userEvent.setup();
    painel();
    await user.click(screen.getByLabelText(/Quando quero sair/));
    await user.selectOptions(screen.getByLabelText('Quero sair até'), 'fevereiro de 2027');
    expect(screen.getByText('Gasto por dia: R$ 54,40')).toBeInTheDocument();
  });

  it('só o botão "Guardar este ritmo" grava (as preferências)', async () => {
    const enviar = vi.fn(async () => new Response('{}', { status: 200 }));
    const user = userEvent.setup();
    painel(g1, 5000, enviar);
    await user.click(screen.getByRole('button', { name: 'Guardar este ritmo' }));
    await waitFor(() => expect(enviar).toHaveBeenCalledTimes(1));
    const [url, init] = enviar.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/mapa/preferencias');
    expect(JSON.parse(init.body as string)).toMatchObject({ gasto_diario_texto: '50', estrategia_sobra: 'avalanche' });
    expect(await screen.findByRole('status')).toHaveTextContent('Guardei esse ritmo.');
  });
});
