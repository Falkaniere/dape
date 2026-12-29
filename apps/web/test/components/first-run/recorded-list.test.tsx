// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RecordedList } from '@/components/first-run/recorded-list';
import { fakeSend } from './support';

describe('RecordedList', () => {
  it('shows nothing when the step is empty', () => {
    const { container } = render(<RecordedList items={[]} onChange={() => undefined} send={fakeSend().send} />);
    expect(container).toBeEmptyDOMElement();
  });
  it('what cannot be removed here has no button', () => {
    render(<RecordedList items={[{ id: 'k', label: 'Nubank', detail: 'Já tem compras', removal: null }]} onChange={() => undefined} send={fakeSend().send} />);
    expect(screen.getByText(/Já tem compras/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
  it('removes a registry by archiving and an installment plan by undoing', async () => {
    const { send, calls } = fakeSend();
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<RecordedList items={[{ id: 'd', label: 'Banco X', detail: 'R$ 1,00', removal: 'debt' }, { id: 't', label: 'Carnê', detail: 'R$ 2,00', removal: 'transaction' }]} onChange={onChange} send={send} />);
    await user.click(screen.getByRole('button', { name: 'Remover Banco X' }));
    expect(calls()).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Confirmar remoção de Banco X' }));
    await user.click(screen.getByRole('button', { name: 'Remover Carnê' }));
    await user.click(screen.getByRole('button', { name: 'Confirmar remoção de Carnê' }));
    expect(calls()).toMatchObject([{ url: '/api/registry/archive', body: { type: 'debt', id: 'd' } }, { url: '/api/transactions/t/undo' }]);
    expect(onChange).toHaveBeenCalledTimes(2);
  });
});
