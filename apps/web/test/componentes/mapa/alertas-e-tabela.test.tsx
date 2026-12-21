// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { centavos, projetar } from '@dape/core';
import type { Degrau } from '@dape/core';
import { carregarGolden } from './golden';
import { vi } from 'vitest';
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { AlertasMes } from '@/componentes/mapa/alertas-mes';
import { TabelaMeses } from '@/componentes/mapa/tabela-meses';

const g1 = carregarGolden('01-emprestimo-boleto.json');
const proj = projetar(g1.snapshot, g1.hoje, { gastoDiario: centavos(5000), estrategiaSobra: 'avalanche', horizonteMeses: 6 });
const degraus: Degrau[] = proj.tipo === 'completa' ? proj.degraus : [];

describe('AlertasMes', () => {
  it('o alerta caixa_negativo aparece no mês certo', () => {
    const marcados = degraus.map((d) => (d.competencia === '2027-03' ? { ...d, alertas: ['caixa_negativo' as const] } : d));
    render(<AlertasMes degraus={marcados} />);
    const alerta = screen.getByRole('alert');
    expect(alerta).toHaveTextContent('Em março de 2027 o caixa fica negativo');
    expect(alerta).toHaveAttribute('data-alerta', 'caixa_negativo');
  });
  it('oferece "Ver como resolver" na Conversa', () => {
    const marcados = degraus.map((d) => (d.competencia === '2027-03' ? { ...d, alertas: ['caixa_negativo' as const] } : d));
    render(<AlertasMes degraus={marcados} />);
    expect(screen.getByRole('link', { name: 'Ver como resolver' })).toHaveAttribute('href', '/conversa');
  });
  it('sem alertas, nada aparece', () => {
    const { container } = render(<AlertasMes degraus={degraus} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('TabelaMeses', () => {
  it('mostra caixa e posição de cada mês, formatados pelo core', () => {
    render(<TabelaMeses degraus={degraus} />);
    expect(screen.getByRole('row', { name: /janeiro de 2027/ })).toHaveTextContent('R$ 1.390,00');
    expect(screen.getByRole('row', { name: /janeiro de 2027/ })).toHaveTextContent('−R$ 1.090,00');
    expect(screen.getByRole('row', { name: /fevereiro de 2027/ })).toHaveTextContent('R$ 260,00');
  });
});
