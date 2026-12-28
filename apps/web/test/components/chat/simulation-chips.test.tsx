// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SimulationChips } from '@/components/chat/simulation-chips';
import { tvSimulation } from '../../fixtures/purchase-simulation';

it('asks for other installments and starts a message with another price', async () => {
  const props = { onSend: vi.fn(), onStart: vi.fn(), disabled: false };
  const { rerender } = render(<SimulationChips {...props} simulation={tvSimulation()} />);
  await userEvent.click(screen.getByRole('button', { name: 'Simular em 5x' }));
  expect(props.onSend).toHaveBeenCalledWith('E em 5x?');
  await userEvent.click(screen.getByRole('button', { name: 'Outro valor' }));
  expect(props.onStart).toHaveBeenCalledWith('E se custar ');
  rerender(<SimulationChips {...props} simulation={tvSimulation({ nInstallments: 5 })} disabled />);
  expect(screen.getByRole('button', { name: 'Simular em 10x' })).toBeDisabled();
});
