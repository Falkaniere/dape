// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StatementCardStep } from '@/components/first-run/statement-card-step';
import { fakeSend } from './support';

describe('StatementCardStep', () => {
  it('shows the error of a card that could not be saved and does not touch the batch', async () => {
    const { send, calls } = fakeSend({ status: 422, body: { error: { message: 'Dê um nome de 1 a 80 caracteres.' } } });
    const onAssign = vi.fn();
    render(<StatementCardStep batchId="b1" draft={{ name: 'Banco', closingDay: 3, dueDay: 10 }} accounts={[{ id: 'a', name: 'Conta' }]} cards={[]} onAssign={onAssign} send={send} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Salvar cartão' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Dê um nome');
    expect(calls()).toHaveLength(1);
    expect(onAssign).not.toHaveBeenCalled();
  });
});
