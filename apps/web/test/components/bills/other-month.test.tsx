// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { OtherMonth } from '@/components/bills/other-month';
import { billsView } from '../../fixtures/bills-view';

const { current, next } = billsView;
const show = (month: typeof next, when: 'previous' | 'next', onUndo = vi.fn()) => {
  const { container } = render(<OtherMonth month={month} when={when} disabled={false} onUndo={onUndo}>em aberto</OtherMonth>);
  return { container, onUndo };
};

describe('OtherMonth', () => {
  it('a payment made ahead can still be undone from here', async () => {
    const { onUndo } = show({ ...next, unpaid: [], paid: current.paid, paidTotal: current.paidTotal }, 'next');
    await userEvent.click(screen.getByText('Pagas em fevereiro: 4, R$ 10.207'));
    await userEvent.click(screen.getByRole('button', { name: 'Desfazer pagamento de Escola' }));
    expect(onUndo).toHaveBeenCalledWith('paid-Escola', 'Escola');
    expect(screen.queryByRole('heading', { name: 'Já pagas' })).toBeNull();
  });
  it('separates the paid ones, and says a past bill is not in the projection', () => {
    show(current, 'previous');
    expect(screen.getByRole('heading', { name: 'Já pagas', hidden: true })).toBeInTheDocument();
    expect(screen.getByText(/não entram na projeção/)).toBeInTheDocument();
  });
  it('says nothing about the projection when only a statement is left: it may still be there', () => {
    show({ ...current, unpaid: current.unpaid.map((p) => ({ ...p, kind: 'statement' as const })) }, 'previous');
    expect(screen.queryByText(/projeção/)).toBeNull();
  });
  it('is not there with nothing in the month', () => {
    expect(show({ ...next, unpaid: [], paid: [] }, 'next').container).toBeEmptyDOMElement();
  });
});
