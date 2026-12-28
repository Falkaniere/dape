// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PaybackForm } from '@/components/spending/payback-form';
import { TODAY, reais, reply, spendingView } from '../../fixtures/spending-view';

const [brother] = spendingView.people as [(typeof spendingView.people)[number]];
const accounts = [{ id: 'cc', name: 'Conta Itaú', type: 'account' as const }];

function show(responses: Response[], person = brother) {
  const send = vi.fn(async () => responses.shift());
  const onSaved = vi.fn();
  render(<PaybackForm person={person} accounts={accounts} send={send as never} onSaved={onSaved} />);
  return { onSaved, sent: () => send.mock.calls.map((c) => JSON.parse((c as unknown as [string, RequestInit])[1].body as string) as Record<string, unknown>) };
}

describe('PaybackForm', () => {
  it('records an income tied to what is owed, starting from what is left', async () => {
    const { sent, onSaved } = show([reply(201)]);
    expect(screen.getByLabelText('Quanto entrou')).toHaveValue('240,00');
    expect(screen.queryByLabelText('De qual compra')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Anotar pagamento' }));
    expect(sent()).toMatchObject([{ type: 'income', amount_text: '240,00', description: 'Irmão pagou', payment_method_id: 'cc', link_id: 'debt', date_text: null, confirm_anyway: false }]);
    expect(onSaved).toHaveBeenCalledWith(false);
  });
  it('a retry that had already been saved says so', async () => {
    const { onSaved } = show([reply(200, { repeated: true })]);
    await userEvent.click(screen.getByRole('button', { name: 'Anotar pagamento' }));
    expect(onSaved).toHaveBeenCalledWith(true);
  });
  it('changing something after the warning checks again', async () => {
    const { sent } = show([reply(409, { suspicions: ['x'] }), reply(201)]);
    await userEvent.click(screen.getByRole('button', { name: 'Anotar pagamento' }));
    await screen.findByRole('button', { name: 'Anotar mesmo assim' });
    await userEvent.type(screen.getByLabelText('Quando (opcional)'), 'ontem');
    await userEvent.click(screen.getByRole('button', { name: 'Anotar pagamento' }));
    expect(sent()[1]).toMatchObject({ confirm_anyway: false });
  });
  it('with more than one purchase, asks which', async () => {
    const other = { receivableId: 'other', description: 'Livro', date: TODAY, left: reais(30) };
    const { sent } = show([reply(201)], { ...brother, debts: [...brother.debts, other] });
    await userEvent.selectOptions(screen.getByLabelText('De qual compra'), 'other');
    expect(screen.getByLabelText('Quanto entrou')).toHaveValue('30,00');
    await userEvent.click(screen.getByRole('button', { name: 'Anotar pagamento' }));
    expect(sent()).toMatchObject([{ link_id: 'other' }]);
  });
  it('one that looks repeated asks before, with the same key', async () => {
    const { sent, onSaved } = show([reply(409, { suspicions: ['x'] }), reply(201)]);
    await userEvent.click(screen.getByRole('button', { name: 'Anotar pagamento' }));
    expect(onSaved).not.toHaveBeenCalled();
    await userEvent.click(await screen.findByRole('button', { name: 'Anotar mesmo assim' }));
    expect(sent()[1]).toMatchObject({ confirm_anyway: true, idempotency_key: sent()[0]?.['idempotency_key'] });
    expect(onSaved).toHaveBeenCalledTimes(1);
  });
  it('shows why it was refused', async () => {
    show([reply(422, { error: { message: 'Não entendi esse valor.' } })]);
    await userEvent.click(screen.getByRole('button', { name: 'Anotar pagamento' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não entendi esse valor.');
  });
});
