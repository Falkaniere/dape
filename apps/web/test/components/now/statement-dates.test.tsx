// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { civilDate } from '@dape/core';
import { StatementDates } from '@/components/now/statement-dates';
import { getNow } from '@/server/use-cases/get-now';
import type { StatementHighlight } from '@/server/use-cases/get-now';
import { TODAY, nowSnapshot, reais } from '../../fixtures/now-snapshot';

const highlight = getNow(nowSnapshot, TODAY).highlight as StatementHighlight;

describe('StatementDates', () => {
  it('says when it closes, when it is due and what pays it', () => {
    render(<StatementDates highlight={highlight} />);
    expect(screen.getByText('Fecha segunda, 25 de janeiro. Vence 5 de fevereiro e é paga com o salário do dia 5.')).toBeInTheDocument();
  });
  it('with more cards, names each one and the statement already closed', () => {
    const [first] = highlight.statements;
    if (!first) throw new Error('no statement');
    render(<StatementDates highlight={{
      ...highlight, statements: [first, { ...first, cardName: 'Nubank', paidWith: { type: 'variable', day: 28 } }],
      closedStatements: [{ cardName: 'Inter', amount: reais(100), dueAt: civilDate('2027-02-03'), overdue: false, partlyPaid: false }, { cardName: 'Visa', amount: reais(70), dueAt: civilDate('2027-01-05'), overdue: true, partlyPaid: true }],
    }} />);
    expect(screen.getByText(/^Cartão principal: fecha segunda/)).toBeInTheDocument();
    expect(screen.getByText('Nubank: fecha segunda, 25 de janeiro. Vence 5 de fevereiro.')).toBeInTheDocument();
    expect(screen.getByText('Inter: já fechou em R$ 100. Vence 3 de fevereiro.')).toBeInTheDocument();
  });
  it('warns when the money of the month only arrives after the due date', () => {
    render(<StatementDates highlight={{ ...highlight, dueDateShortfall: reais(200) }} />);
    expect(screen.getByText('No vencimento ainda faltam R$ 200: parte do dinheiro do mês só entra depois.')).toBeInTheDocument();
  });
});
