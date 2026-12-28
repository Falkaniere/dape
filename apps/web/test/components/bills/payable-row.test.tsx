// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Payable } from '@dape/core';
import { PayableRow } from '@/components/bills/payable-row';
import { TODAY, billsView } from '../../fixtures/bills-view';

const [power] = billsView.current.unpaid as [Payable];

describe('PayableRow', () => {
  it('shows day, name and amount, and asks to pay', async () => {
    const onPay = vi.fn();
    render(<ul><PayableRow item={power} today={TODAY} onPay={onPay} /></ul>);
    expect(screen.getByRole('listitem')).toHaveTextContent('15 sex Luz R$ 245 Vence em 2 dias');
    await userEvent.click(screen.getByRole('button', { name: 'Já paguei Luz' }));
    expect(onPay).toHaveBeenCalledOnce();
  });
  it('has no button where there is no payment to record', () => {
    render(<ul><PayableRow item={{ ...power, kind: 'installment', canPay: false }} today={TODAY} onPay={() => undefined} /></ul>);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
