// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { MissingData } from '@/components/now/missing-data';
import { getNow } from '@/server/use-cases/get-now';
import { TODAY, nowSnapshot, reais } from '../../fixtures/now-snapshot';

describe('MissingData', () => {
  const missing = getNow({ ...nowSnapshot, cards: [], transactions: [], installments: [], statements: [] }, TODAY).highlight;
  if (missing.type !== 'missing') throw new Error(missing.type);

  it('lists what is known and what is missing', () => {
    render(<MissingData highlight={missing} onAddCard={() => undefined} />);
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Renda, todo dia 5 R$ 8.488', 'Contas fixas por mês R$ 5.100', 'Saldo hoje R$ 1.245', 'Cartão de crédito falta',
    ]);
    expect(screen.getByText('Não usa cartão? Janeiro termina em −R$ 3.855.')).toBeInTheDocument();
  });
  it.each([
    ['income', 'Falta a sua renda para saber quanto cabe', 'Informar minha renda', '/first-run?step=incomes&from=now'],
    ['balance', 'Falta o seu saldo para saber quanto cabe', 'Informar meu saldo', '/money'],
  ] as const)('without the %s, leads to where it is informed', (what, title, action, href) => {
    render(<MissingData highlight={{ ...missing, missing: [what], monthEnd: null, known: { income: null, bills: reais(0), balance: null } }} onAddCard={() => undefined} />);
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(title);
    expect(screen.getByRole('link', { name: action })).toHaveAttribute('href', href);
    expect(screen.getByText('nenhuma')).toBeInTheDocument();
  });
  it('who does not use a card is not asked for one', () => {
    render(<MissingData highlight={{ ...missing, missing: ['balance'], monthEnd: null, usesCard: false, known: { ...missing.known, balance: null } }} onAddCard={() => undefined} />);
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Falta o seu saldo para saber como o mês termina');
    expect(screen.getAllByRole('listitem').at(-1)).toHaveTextContent('Cartão de crédito não usa');
  });
});
