// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReviewLine } from '@/components/documents/review-line';
import { reviewItem } from '../../fixtures/review-batch';

it('the whole row is the target, and says what the line is', async () => {
  const onToggle = vi.fn();
  render(<ul><ReviewLine item={reviewItem()} checked onToggle={onToggle} /></ul>);
  expect(screen.getByRole('checkbox', { name: 'Supermercado 18 dez R$ 287,60' })).toBeChecked();
  await userEvent.setup().click(screen.getByText('Supermercado'));
  expect(onToggle).toHaveBeenCalledOnce();
});

it('a possible duplicate says so in words, with the amount crossed out while unchecked', () => {
  const { container } = render(<ul><ReviewLine item={reviewItem({ duplicate: { type: 'same_document' } })} checked={false} onToggle={vi.fn()} /></ul>);
  expect(screen.getByText('Possível duplicata: mesmo valor, mesmo dia')).toBeInTheDocument();
  expect(container.querySelector('s')).toHaveTextContent('R$ 287,60');
  expect(container.innerHTML).not.toContain('alert');
});

it('an incomplete line cannot be checked and says what is missing', () => {
  render(<ul><ReviewLine item={reviewItem({ status: 'needs_data', amount: null, missing: [{ field: 'amount', question: 'Qual é o valor?' }] })} checked={false} onToggle={vi.fn()} /></ul>);
  expect(screen.getByRole('checkbox')).toBeDisabled();
  expect(screen.getByText('Falta: Qual é o valor?')).toBeInTheDocument();
});
