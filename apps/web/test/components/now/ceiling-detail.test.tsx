// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CeilingDetail } from '@/components/now/ceiling-detail';
import { getNow } from '@/server/use-cases/get-now';
import type { StatementHighlight } from '@/server/use-cases/get-now';
import { TODAY, nowSnapshot, reais } from '../../fixtures/now-snapshot';

const highlight = getNow(nowSnapshot, TODAY).highlight as StatementHighlight;

afterEach(() => vi.unstubAllGlobals());

describe('CeilingDetail', () => {
  it.each([[true, 'open'], [false, 'closed']])('with a wide screen %s, starts %s', (matches, state) => {
    vi.stubGlobal('matchMedia', () => ({ matches, addEventListener: () => undefined, removeEventListener: () => undefined }));
    render(<CeilingDetail highlight={highlight} />);
    expect(screen.getByRole('group')).toHaveProperty('open', state === 'open');
  });
  it('opens the sum that gives the ceiling', () => {
    render(<CeilingDetail highlight={highlight} />);
    expect(screen.getByText('O máximo que a fatura pode ter sem faltar dinheiro')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Entra em fevereiro R$ 8.488', 'Saldo no fim de janeiro R$ 815', 'Contas e outras saídas −R$ 5.100', 'Teto da fatura R$ 4.203',
    ]);
  });
  it('marks the rows that carry an estimate', () => {
    render(<CeilingDetail highlight={{ ...highlight, estimatedInCeiling: { previousBalance: reais(100), otherOutflows: reais(300) } }} />);
    expect(screen.getByText('Saldo no fim de janeiro (com estimativa)')).toBeInTheDocument();
    expect(screen.getByText('Contas e outras saídas (com estimativa)')).toBeInTheDocument();
  });
  it('due in the current month, starts from the reported balance and not from the end of the last month', () => {
    render(<CeilingDetail highlight={{ ...highlight, dueThisMonth: true }} />);
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Último saldo informado R$ 815', 'Entra em fevereiro depois disso R$ 8.488', 'Contas e outras saídas −R$ 5.100', 'Teto da fatura R$ 4.203',
    ]);
  });
});
