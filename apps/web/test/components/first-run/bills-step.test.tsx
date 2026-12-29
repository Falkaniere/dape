// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { BillsStep } from '@/components/first-run/bills-step';
import { fakeSend } from './support';

describe('BillsStep', () => {
  it('asks for the bills and keeps the debts folded', () => {
    render(<BillsStep accounts={[]} today="2027-01-05" onChange={() => undefined} send={fakeSend().send} />);
    expect(screen.getByRole('form', { name: 'Nova conta a pagar' })).toBeInTheDocument();
    expect(screen.getByRole('group')).not.toHaveAttribute('open');
    expect(screen.getByText('Tenho empréstimo, carnê ou outra dívida')).toBeInTheDocument();
    expect(screen.getByLabelText('Que tipo de dívida é')).toBeInTheDocument();
  });
});
