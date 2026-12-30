// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { cents, civilDate } from '@dape/core';
import type { ReferenceMonth } from '@dape/core';
import { ReviewLine } from '@/components/documents/review-line';
import { reviewItem } from '../../fixtures/review-batch';

it('the whole row is the target, and says what the line is', async () => {
  const onToggle = vi.fn();
  render(<ul><ReviewLine item={reviewItem()} checked onToggle={onToggle} onAnswer={vi.fn()} /></ul>);
  expect(screen.getByRole('checkbox', { name: 'Supermercado 18 dez R$ 287,60' })).toBeChecked();
  await userEvent.setup().click(screen.getByText('Supermercado'));
  expect(onToggle).toHaveBeenCalledOnce();
});

it('a possible duplicate says so in words, with the amount crossed out while unchecked', () => {
  const { container } = render(<ul><ReviewLine item={reviewItem({ duplicate: { type: 'same_document' } })} checked={false} onToggle={vi.fn()} onAnswer={vi.fn()} /></ul>);
  expect(screen.getByText('Possível repetição: mesmo valor, mesmo dia')).toBeInTheDocument();
  expect(container.querySelector('s')).toHaveTextContent('R$ 287,60');
  expect(container.innerHTML).not.toContain('alert');
});

it('an incomplete line cannot be checked and says what is missing', () => {
  render(<ul><ReviewLine item={reviewItem({ status: 'needs_data', amount: null, missing: [{ field: 'amount', question: 'Qual é o valor?' }] })} checked={false} onToggle={vi.fn()} onAnswer={vi.fn()} /></ul>);
  expect(screen.getByRole('checkbox')).toBeDisabled();
  expect(screen.getByText('Falta: Qual é o valor?')).toBeInTheDocument();
});

it('while checked, asks if it is what is registered; the answer is not a click on the line', async () => {
  const [onToggle, onAnswer] = [vi.fn(), vi.fn()];
  const rent = { kind: 'bill' as const, id: 'rent', name: 'Aluguel', reference_month: '2026-12' as ReferenceMonth, amount: cents(28760), due_at: civilDate('2026-12-20') };
  const item = reviewItem({ registered: rent });
  const { rerender } = render(<ul><ReviewLine item={item} checked onToggle={onToggle} onAnswer={onAnswer} /></ul>);
  expect(screen.getByRole('group', { name: 'É Aluguel, a conta de R$ 287,60 que você cadastrou para 20 de dezembro?' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('radio', { name: 'Sim' }));
  await userEvent.click(screen.getByRole('radio', { name: 'Não' }));
  expect(onAnswer.mock.calls).toEqual([[{ id: 'rent', reference_month: '2026-12' }], ['apart']]);
  expect(onToggle).not.toHaveBeenCalled();
  rerender(<ul><ReviewLine item={item} checked answer="apart" onToggle={onToggle} onAnswer={onAnswer} /></ul>);
  expect(screen.getByRole('radio', { name: 'Não' })).toBeChecked();
  rerender(<ul><ReviewLine item={item} checked={false} onToggle={onToggle} onAnswer={onAnswer} /></ul>);
  expect(screen.queryByRole('radio')).toBeNull();
});

it('only a checked purchase can be said to be of someone else', async () => {
  const onOwner = vi.fn();
  const { rerender } = render(<ul><ReviewLine item={reviewItem()} checked onToggle={vi.fn()} onAnswer={vi.fn()} onOwner={onOwner} /></ul>);
  await userEvent.click(screen.getByRole('button', { name: 'De outra pessoa: Supermercado' }));
  await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
  expect(onOwner).not.toHaveBeenCalled();
  expect(screen.getByLabelText('De quem é?')).toHaveAttribute('maxlength', '60');
  rerender(<ul><ReviewLine item={reviewItem()} checked={false} onToggle={vi.fn()} onAnswer={vi.fn()} onOwner={onOwner} /></ul>);
  expect(screen.queryByRole('button', { name: /De outra pessoa/ })).toBeNull();
  rerender(<ul><ReviewLine item={reviewItem({ canBeThirdParty: false })} checked onToggle={vi.fn()} onAnswer={vi.fn()} onOwner={onOwner} /></ul>);
  expect(screen.queryByRole('button', { name: /De outra pessoa/ })).toBeNull();
});
