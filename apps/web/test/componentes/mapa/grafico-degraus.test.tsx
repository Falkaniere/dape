// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { centavos, projetar } from '@dape/core';
import { carregarGolden } from './golden';
import { GraficoDegraus } from '@/componentes/mapa/grafico-degraus';

const g1 = carregarGolden('01-emprestimo-boleto.json');

describe('GraficoDegraus', () => {
  const p = projetar(g1.snapshot, g1.hoje, { gastoDiario: centavos(5000), estrategiaSobra: 'avalanche' });
  if (p.tipo !== 'completa') throw new Error('golden incompleto');
  it('tem um degrau por mês (2 ou mais) e rotula o zero como "o chão"', () => {
    const { container } = render(<GraficoDegraus degraus={p.degraus} />);
    expect(container.querySelectorAll('[data-degrau]').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('o chão')).toBeInTheDocument();
  });
  it('degraus negativos ficam abaixo do chão e positivos acima', () => {
    const { container } = render(<GraficoDegraus degraus={p.degraus} />);
    const jan = container.querySelector('[data-degrau="2027-01"]') as SVGRectElement;
    const fev = container.querySelector('[data-degrau="2027-02"]') as SVGRectElement;
    const chao = Number(container.querySelector('line')?.getAttribute('y1'));
    expect(Number(jan.getAttribute('y'))).toBeCloseTo(chao, 5); // posição negativa: o retângulo desce a partir do chão
    expect(Number(fev.getAttribute('y')) + Number(fev.getAttribute('height'))).toBeCloseTo(chao, 5); // positiva: sobe até o chão
  });
  it('mostra no máximo 12 meses, com o nome curto de cada um', () => {
    const { container } = render(<GraficoDegraus degraus={p.degraus} />);
    expect(container.querySelectorAll('[data-degrau]').length).toBeLessThanOrEqual(12);
    expect(screen.getByText('Jan')).toBeInTheDocument();
    expect(screen.getByText('Fev')).toBeInTheDocument();
  });
  it('desenha o terreno (o buraco e a escada) e marca o mês atual com o ponto amarelo', () => {
    const { container } = render(<GraficoDegraus degraus={p.degraus} />);
    expect(container.querySelector('[data-terreno]')?.getAttribute('d')).toMatch(/^M0 /);
    expect(container.querySelector('circle')).toHaveAttribute('fill', '#FFC02E');
  });
  it('com mês de saída, finca a bandeira nele com o nome do mês', () => {
    render(<GraficoDegraus degraus={p.degraus} mesSaida={p.mesSaida} />);
    expect(p.mesSaida).toBe('2027-02');
    expect(screen.getByText('Fevereiro')).toBeInTheDocument();
  });
  it('sem mês de saída, não há bandeira', () => {
    const { container } = render(<GraficoDegraus degraus={p.degraus} mesSaida={null} />);
    expect(container.querySelector('[data-bandeira]')).toBeNull();
  });
  it('sem degraus não renderiza', () => {
    const { container } = render(<GraficoDegraus degraus={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
