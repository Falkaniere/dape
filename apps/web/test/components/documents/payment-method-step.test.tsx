// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
vi.mock('next/link', () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));
import { PaymentMethodStep } from '@/components/documents/payment-method-step';
import { fakeSend } from '../first-run/support';

const paymentMethods = [{ id: 'c1', name: 'Conta Itaú', type: 'account' as const }, { id: 'k1', name: 'Visa', type: 'card' as const }];

describe('PaymentMethodStep', () => {
  it('assigns the chosen account or card and hands over the lines', async () => {
    const { send, calls } = fakeSend({ status: 200, body: { items: [] } });
    const onAssign = vi.fn();
    render(<PaymentMethodStep batchId="b1" paymentMethods={paymentMethods} onAssign={onAssign} send={send} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Visa' }));
    expect(calls()).toEqual([{ url: '/api/batches/b1/payment-method', body: { payment_method_id: 'k1' } }]);
    expect(onAssign).toHaveBeenCalledWith([]);
  });

  it('shows the error and lets the person try again', async () => {
    const { send } = fakeSend({ status: 500, body: {} });
    const onAssign = vi.fn();
    render(<PaymentMethodStep batchId="b1" paymentMethods={paymentMethods} onAssign={onAssign} send={send} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Conta Itaú' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não deu para usar essa conta agora.');
    expect(screen.getByRole('button', { name: 'Conta Itaú' })).toBeEnabled();
    expect(onAssign).not.toHaveBeenCalled();
  });

  it('with nothing registered, points to Contas', () => {
    render(<PaymentMethodStep batchId="b1" paymentMethods={[]} onAssign={vi.fn()} send={fakeSend().send} />);
    expect(screen.getByRole('link', { name: 'Cadastrar em Contas' })).toHaveAttribute('href', '/accounts');
  });
});
