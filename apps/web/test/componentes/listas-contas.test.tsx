// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ListaContasAPagar } from '@/componentes/contas/lista-contas-a-pagar';
import { ListaParcelas } from '@/componentes/contas/lista-parcelas';

describe('ListaContasAPagar', () => {
  it('agrupa por período com total e itens com dia e dia da semana', () => {
    render(<ListaContasAPagar periodos={[{ titulo: 'Até 31 de dezembro', total: 110000 as never, itens: [
      { compromissoId: 'a', descricao: 'Luz e condomínio', valor: 31000 as never, vence: '2026-12-18' as never, dia: 18, diaDaSemana: 'sex' },
    ] }]} />);
    expect(screen.getByRole('heading', { name: 'Até 31 de dezembro' })).toBeInTheDocument();
    expect(screen.getByText('Luz e condomínio').closest('li')).toHaveTextContent('18 sex');
    expect(screen.getByText('18')).toBeInTheDocument();
    expect(screen.getByText('R$ 310,00')).toBeInTheDocument();
    expect(screen.getByText('R$ 1.100,00')).toBeInTheDocument();
  });
  it('sem contas, diz que não há nada', () => {
    render(<ListaContasAPagar periodos={[]} />);
    expect(screen.getByText('Nada a pagar por enquanto.')).toBeInTheDocument();
  });
});

describe('ListaParcelas', () => {
  it('mostra o mês em que cada parcela acaba e quando não sobra nenhuma', () => {
    render(<ListaParcelas parcelas={{
      titulo: 'Celular e mais duas', totalMensal: 74000 as never, mesSemParcelas: '2027-07' as never,
      itens: [{ lancamentoId: 'c', descricao: 'Celular', valorParcela: 19000 as never, restantes: 7, fimEm: '2027-06' as never }],
      linhaDoTempo: [{ competencia: '2026-12' as never, ativos: ['c'] }],
    }} />);
    expect(screen.getByText('Celular e mais duas: R$ 740,00 por mês')).toBeInTheDocument();
    expect(screen.getByText('Em julho de 2027 não sobra nenhuma parcela.')).toBeInTheDocument();
    expect(screen.getByText(/Celular · acaba em junho de 2027/)).toBeInTheDocument();
  });
  it('a barra de cada parcela mede os meses que faltam na linha do tempo (até o fim dela)', () => {
    const linhaDoTempo = ['2027-01', '2027-02', '2027-03', '2027-04'].map((c) => ({ competencia: c as never, ativos: ['c'] }));
    const { container } = render(<ListaParcelas parcelas={{
      titulo: 'Celular e mais duas', totalMensal: 74000 as never, mesSemParcelas: '2027-07' as never, linhaDoTempo,
      itens: [
        { lancamentoId: 'c', descricao: 'Celular', valorParcela: 19000 as never, restantes: 1, fimEm: '2027-01' as never },
        { lancamentoId: 'e', descricao: 'Empréstimo', valorParcela: 31000 as never, restantes: 9, fimEm: '2027-09' as never },
      ],
    }} />);
    expect((container.querySelector('[data-barra="c"]') as HTMLElement).style.width).toBe('25%');
    expect((container.querySelector('[data-barra="e"]') as HTMLElement).style.width).toBe('100%');
    expect(screen.getByText('Jan')).toBeInTheDocument();
    expect(screen.getByText('Abr')).toBeInTheDocument();
  });
  it('sem parcelas não renderiza nada', () => {
    const { container } = render(<ListaParcelas parcelas={{ titulo: '', totalMensal: 0 as never, mesSemParcelas: null, itens: [], linhaDoTempo: [] }} />);
    expect(container).toBeEmptyDOMElement();
  });
});
