// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { cents, civilDate } from '@dape/core';
import type { ReferenceMonth } from '@dape/core';
import { RegistryQuestion } from '@/components/registry-question';

const rent = { kind: 'bill' as const, id: 'rent', name: 'Aluguel', reference_month: '2027-01' as ReferenceMonth, amount: cents(80000), due_at: civilDate('2027-01-20') };
const salary = { ...rent, kind: 'income' as const, id: 'salary', name: 'Salário', amount: cents(300000), due_at: civilDate('2027-02-05'), reference_month: '2027-02' as ReferenceMonth };

describe('RegistryQuestion', () => {
  it('one bill: says which one and takes yes or no', async () => {
    const onAnswer = vi.fn();
    render(<RegistryQuestion matches={[rent]} onAnswer={onAnswer} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Você já cadastrou Aluguel, de R$ 800, para 20 de janeiro. É esse pagamento?');
    await userEvent.click(screen.getByRole('button', { name: 'Sim, é esse' }));
    await userEvent.click(screen.getByRole('button', { name: 'Não, é outro gasto' }));
    expect(onAnswer.mock.calls).toEqual([[{ id: 'rent', reference_month: '2027-01' }], ['apart']]);
  });
  it('an income, also without a name', () => {
    const { rerender } = render(<RegistryQuestion matches={[salary]} onAnswer={() => undefined} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Você já cadastrou a renda Salário, de R$ 3.000, para 5 de fevereiro. É ela?');
    expect(screen.getByRole('button', { name: 'Não, é outra entrada' })).toBeInTheDocument();
    rerender(<RegistryQuestion matches={[{ ...salary, name: null }]} onAnswer={() => undefined} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Você já cadastrou uma renda, de R$ 3.000, para 5 de fevereiro. É ela?');
  });
  it('more than one: each has its button', async () => {
    const onAnswer = vi.fn();
    render(<RegistryQuestion matches={[rent, { ...rent, id: 'condo', name: 'Condomínio' }]} onAnswer={onAnswer} />);
    await userEvent.click(screen.getByRole('button', { name: 'Condomínio, de 20 de janeiro' }));
    expect(onAnswer).toHaveBeenCalledWith({ id: 'condo', reference_month: '2027-01' });
    expect(screen.getByRole('button', { name: 'Nenhum, é outro gasto' })).toBeInTheDocument();
  });
  it('waits while the answer is being saved', () => {
    render(<RegistryQuestion matches={[rent]} onAnswer={() => undefined} busy />);
    for (const b of screen.getAllByRole('button')) expect(b).toBeDisabled();
  });
});
