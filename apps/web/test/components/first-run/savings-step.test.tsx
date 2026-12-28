// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { cents } from '@dape/core';
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => undefined }) }));
import { SavingsStep } from '@/components/first-run/savings-step';
import { fakeSend } from './support';

describe('SavingsStep', () => {
  it('asks the missing balance and shows the known one, which can be corrected', async () => {
    const { send, calls } = fakeSend();
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<SavingsStep accounts={[{ id: 'a', name: 'Conta', balance: null }, { id: 'b', name: 'Poupança', balance: cents(120000) }]} settlement={null} onChange={onChange} send={send} />);
    expect(screen.getByText('R$ 1.200,00')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Tem cartão de crédito? Envie a última fatura' })).toHaveAttribute('href', '/first-run/statement');
    expect(screen.getAllByText('Corrigir saldo')).toHaveLength(1);
    await user.type(screen.getByLabelText('Saldo de hoje de Conta'), '500');
    await user.click(screen.getAllByRole('button', { name: 'Informar saldo' })[0]!);
    expect(calls()).toMatchObject([{ url: '/api/registry/balances', body: { account_id: 'a', amount_text: '500' } }]);
    expect(onChange).toHaveBeenCalled();
  });
});
