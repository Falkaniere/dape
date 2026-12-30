// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { cents } from '@dape/core';
import { ReviewTotals } from '@/components/documents/review-totals';
import { reviewBatch } from '../../fixtures/review-batch';

const check = (difference: number | null, recordedSum = 0) => ({ checkedSum: cents(433820), recordedSum: cents(recordedSum), leftOutSum: cents(0), difference: difference === null ? null : cents(difference) });
const batch = (over = {}) => reviewBatch({ documentTotal: cents(438520), ...over });

describe('ReviewTotals', () => {
  it('brief: the difference is a pending item, never adjusted, and never red', () => {
    const { container } = render(<ReviewTotals batch={batch()} check={check(4700)} />);
    expect(container.querySelector('dl')).toHaveTextContent('Soma das linhas marcadasR$ 4.338,20Total da fatura no PDFR$ 4.385,20DiferençaR$ 47,00');
    expect(screen.getByText('Pendência de R$ 47,00.')).toBeInTheDocument();
    expect(container.innerHTML).not.toContain('alert');
  });

  it('shows the other parts of the sum only when they exist', () => {
    render(<ReviewTotals batch={batch({ carried: cents(1000) })} check={check(0, 3700)} />);
    expect(screen.getByText('Repetidas que já estão no app')).toBeInTheDocument();
    expect(screen.getByText('Saldo da fatura anterior')).toBeInTheDocument();
    expect(screen.getByText('As linhas fecham com o total.')).toBeInTheDocument();
    expect(screen.queryByText('Diferença')).toBeNull();
  });

  it('says how much of the checked lines is of other people', () => {
    render(<ReviewTotals batch={batch()} check={check(0)} thirdPartySum={cents(18000)} />);
    expect(screen.getByText('inclui R$ 180,00 de outras pessoas')).toBeInTheDocument();
  });

  it('without a total, says there is nothing to check against', () => {
    render(<ReviewTotals batch={batch({ documentTotal: null, source: 'spreadsheet' })} check={check(null)} />);
    expect(screen.getByText('A planilha não traz um total para conferir com a soma.')).toBeInTheDocument();
    expect(screen.queryByText(/Total da fatura/)).toBeNull();
  });
});
