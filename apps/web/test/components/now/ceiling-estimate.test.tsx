// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CeilingEstimate } from '@/components/now/ceiling-estimate';
import { getNow } from '@/server/use-cases/get-now';
import type { StatementHighlight } from '@/server/use-cases/get-now';
import { TODAY, nowSnapshot, reais } from '../../fixtures/now-snapshot';

const highlight = getNow(nowSnapshot, TODAY).highlight as StatementHighlight;

describe('CeilingEstimate', () => {
  it('sums what is estimated before the month and in it', () => {
    render(<CeilingEstimate highlight={{ ...highlight, estimatedInCeiling: { previousBalance: reais(174.5), otherOutflows: reais(300) } }} />);
    expect(screen.getByText('Estimativa: o teto já desconta R$ 474,50 de gastos fora do cartão.')).toBeInTheDocument();
  });
  it('says nothing when the ceiling has no estimate', () => {
    expect(render(<CeilingEstimate highlight={highlight} />).container).toBeEmptyDOMElement();
  });
});
