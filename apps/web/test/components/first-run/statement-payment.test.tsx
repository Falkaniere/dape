// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StatementPayment } from '@/components/first-run/statement-payment';
import { fakeSend } from './support';

describe('StatementPayment', () => {
  it('offers to try again when the payment could not be recorded', async () => {
    const { send } = fakeSend({ status: 500, body: {} }, { status: 200, body: { type: 'paid' } });
    render(<StatementPayment batchId="b1" payOn={null} send={send} />);
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Tentar anotar de novo' }));
    expect(await screen.findByText('Anotei o pagamento dessa fatura.')).toBeInTheDocument();
  });
});
