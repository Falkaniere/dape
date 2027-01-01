// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { referenceMonth } from '@dape/core';
import { PaceCard } from '@/components/now/pace-card';
import { getNow } from '@/server/use-cases/get-now';
import type { StatementHighlight } from '@/server/use-cases/get-now';
import { TODAY, nowSnapshot, reais } from '../../fixtures/now-snapshot';

const highlight = getNow(nowSnapshot, TODAY).highlight as StatementHighlight;
const fits = { ...highlight, pace: { perDay: reais(20), monthEnd: reais(83) } };
const show = (h: StatementHighlight) => render(<PaceCard highlight={h} />);

describe('PaceCard', () => {
  it('puts the pace beside what fits per day when the month would pass the ceiling', () => {
    show(highlight);
    expect(screen.getByText('Se continuar assim, passa R$ 889,75 do teto')).toBeInTheDocument();
    expect(screen.getByText('Você costuma gastar').parentElement).toHaveTextContent('R$ 110,25 por dia');
    expect(screen.getByText('Para não passar').parentElement).toHaveTextContent('R$ 26,91 por dia');
    expect(screen.getByText(/^Estimativa/)).toHaveTextContent('Estimativa. Fevereiro terminaria em −R$ 889,75.');
    expect(screen.getByRole('link', { name: 'Ver a projeção' })).toHaveAttribute('href', '/outlook');
  });
  it('says it stays within the ceiling when the pace fits', () => {
    show(fits);
    expect(screen.getByText('Se continuar assim, fica dentro do teto')).toBeInTheDocument();
    expect(screen.getByText(/^Estimativa/)).toHaveTextContent('Estimativa. Fevereiro terminaria em R$ 83.');
  });
  it('does not celebrate while an earlier month ends below zero', () => {
    show({ ...fits, monthShortfall: { referenceMonth: referenceMonth('2027-01'), endBalance: reais(-85), estimate: reais(0) } });
    expect(screen.queryByText(/fica dentro do teto/)).not.toBeInTheDocument();
    expect(screen.getByText('Para não passar')).toBeInTheDocument();
  });
  it('without history gives only what fits per day, until the closing, and asks for a statement', () => {
    show({ ...highlight, pace: null });
    expect(screen.getByText(/Para não passar:/)).toHaveTextContent('Para não passar: R$ 26,91 por dia, até dia 25');
    expect(screen.getByText('Para estimar quanto você gasta por dia, falta uma fatura fechada.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Enviar as últimas faturas' })).toHaveAttribute('href', '/documents/statements');
  });
  it('names the card left out of the estimate', () => {
    show({ ...highlight, cardsWithoutPace: ['Nubank'] });
    expect(screen.getByText(/^Estimativa/)).toHaveTextContent('Sem histórico, Nubank fica de fora.');
  });
  it('with statements of more than one card and no history, says until the last closing', () => {
    show({ ...highlight, pace: null, statements: [...highlight.statements, { cardId: 'n', cardName: 'Nubank', closesAt: TODAY, dueAt: TODAY, paidWith: null }] });
    expect(screen.getByText(/Para não passar:/)).toHaveTextContent('até dia 25');
  });
});
