// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { cents, referenceMonth } from '@dape/core';
import { DiscrepancyList } from '@/components/spending/discrepancy-list';
import type { Discrepancy } from '@/server/ports/discrepancies-repository';
import { fakeSend } from '../first-run/support';

const discrepancy = (over: Partial<Discrepancy> = {}): Discrepancy => ({ id: 'd1', cardId: 'c', cardName: 'Itaú', referenceMonth: referenceMonth('2026-12'), amount: cents(4700), ...over });

describe('DiscrepancyList', () => {
  it('says how much and of which statement, with an icon and words, never in red', () => {
    const { container } = render(<DiscrepancyList discrepancies={[discrepancy()]} onChanged={vi.fn()} send={fakeSend().send} />);
    expect(container).toHaveTextContent('Pendência de R$ 47,00 na fatura de dezembro (Itaú). O documento cobra mais do que está no app.');
    expect(container.querySelector('svg')).toBeInTheDocument();
    expect(container.innerHTML).not.toContain('alert');
  });

  it('the other way around, and for a document that is not a statement', () => {
    const { container } = render(<DiscrepancyList discrepancies={[discrepancy({ amount: cents(-500), cardName: null, referenceMonth: null })]} onChanged={vi.fn()} send={fakeSend().send} />);
    expect(container).toHaveTextContent('Pendência de R$ 5,00 em um documento que você enviou. O app tem mais do que o documento cobra.');
  });

  it('only the user solves it, and it can be taken back', async () => {
    const { send, calls } = fakeSend({ status: 200, body: {} }, { status: 200, body: {} });
    const onChanged = vi.fn();
    const user = userEvent.setup();
    const { rerender, container } = render(<DiscrepancyList discrepancies={[discrepancy()]} onChanged={onChanged} send={send} />);
    await user.click(screen.getByRole('button', { name: 'Já resolvi' }));
    rerender(<DiscrepancyList discrepancies={[]} onChanged={onChanged} send={send} />);
    expect(await screen.findByRole('status')).toHaveTextContent('Pendência de R$ 47,00 resolvida.');
    await user.click(screen.getByRole('button', { name: 'Desfazer' }));
    expect(calls()).toEqual([{ url: '/api/discrepancies/d1', body: { status: 'resolved' } }, { url: '/api/discrepancies/d1', body: { status: 'pending' } }]);
    expect(onChanged).toHaveBeenCalledTimes(2);
    await vi.waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it('with nothing pending, there is no section', () => {
    expect(render(<DiscrepancyList discrepancies={[]} onChanged={vi.fn()} send={fakeSend().send} />).container).toBeEmptyDOMElement();
  });
});
