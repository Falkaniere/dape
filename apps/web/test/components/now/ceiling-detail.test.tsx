// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CeilingDetail } from '@/components/now/ceiling-detail';
import { getNow } from '@/server/use-cases/get-now';
import type { StatementHighlight } from '@/server/use-cases/get-now';
import { TODAY, nowSnapshot, reais } from '../../fixtures/now-snapshot';

const highlight = getNow(nowSnapshot, TODAY).highlight as StatementHighlight;

describe('CeilingDetail', () => {
  it('opens the sum that gives the ceiling', () => {
    render(<CeilingDetail highlight={highlight} />);
    expect(screen.getByText('O máximo que a fatura pode ter sem faltar dinheiro')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Entra em fevereiro R$ 8.488', 'Saldo no fim de janeiro R$ 815', 'Contas e outras saídas −R$ 5.100', 'Teto da fatura R$ 4.203',
    ]);
  });
  it('marks the part that is an estimate', () => {
    render(<CeilingDetail highlight={{ ...highlight, ceilingParts: { ...highlight.ceilingParts, accountEstimate: reais(300) } }} />);
    expect(screen.getByText('Inclui a estimativa de R$ 300 de gastos fora do cartão.')).toBeInTheDocument();
  });
});
