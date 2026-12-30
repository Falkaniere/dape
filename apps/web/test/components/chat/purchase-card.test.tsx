// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { PurchaseCard } from '@/components/chat/purchase-card';
import { tvSimulation } from '../../fixtures/purchase-simulation';

it('compares the ways of buying in a table, with red only for a negative balance', () => {
  render(<PurchaseCard simulation={tvSimulation()} />);
  expect(screen.getAllByRole('columnheader').map((c) => c.textContent)).toEqual(['Como', 'Pior mês', 'Volta ao azul']);
  const [, without, installments, , later] = screen.getAllByRole('row') as [HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement];
  expect(within(without).getByRole('rowheader')).toHaveTextContent('Sem a compra para comparar');
  expect(installments).toHaveTextContent('abril e maio, −R$ 1.858');
  expect(within(installments).getByText('−R$ 1.858').className).toContain('text-alert');
  expect(within(installments).getByText('agosto').tagName).toBe('STRONG');
  expect(within(without).getByText('julho').tagName).not.toBe('STRONG');
  expect(later).toHaveTextContent('nenhum mês negativo piora');
  expect(screen.getByText('Agora, piora o buraco. Em setembro, não piora nenhum mês negativo.').tagName).toBe('STRONG');
  expect(screen.getByText('Fato:')).toBeInTheDocument();
  expect(screen.getByText('Estimativa:')).toBeInTheDocument();
});
