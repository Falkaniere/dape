// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StatementBar } from '@/components/now/statement-bar';
import { getNow } from '@/server/use-cases/get-now';
import type { StatementHighlight } from '@/server/use-cases/get-now';
import { TODAY, nowSnapshot, reais } from '../../fixtures/now-snapshot';

const highlight = getNow(nowSnapshot, TODAY).highlight as StatementHighlight;

describe('StatementBar', () => {
  it('has a written legend: the drawing is not the only sign', () => {
    render(<StatementBar highlight={highlight} />);
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Gastos R$ 2.512', 'Parcelas R$ 1.128', 'De Irmão R$ 240', 'Ainda cabe R$ 323']);
  });
  it('leaves out what the statement does not have, and groups several people', () => {
    render(<StatementBar highlight={{ ...highlight, parts: { ...highlight.parts, installments: reais(0), people: ['Bia', 'Leo'] } }} />);
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Gastos R$ 2.512', 'De terceiros R$ 240', 'Ainda cabe R$ 323']);
  });
});
