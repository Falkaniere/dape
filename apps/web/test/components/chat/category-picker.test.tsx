// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CategoryPicker } from '@/components/chat/category-picker';
import { CATEGORIES } from '@/server/validation/transaction-input';

describe('CategoryPicker', () => {
  it('offers every category in Portuguese and reports the choice', async () => {
    const onChange = vi.fn();
    render(<CategoryPicker value="mercado" onChange={onChange} />);
    const select = screen.getByRole('combobox', { name: 'Categoria' });
    expect(select).toHaveDisplayValue('Mercado');
    expect(screen.getAllByRole('option')).toHaveLength(CATEGORIES.length);
    await userEvent.selectOptions(select, 'Comer fora');
    expect(onChange).toHaveBeenCalledWith('restaurantes');
  });
  it('without a category, invites to choose one', () => {
    render(<CategoryPicker value={null} onChange={() => undefined} />);
    expect(screen.getByRole('combobox', { name: 'Categoria' })).toHaveDisplayValue('Sem categoria');
  });
  it('offers the categories the user created, and keeps the current one even when it is not in the list', () => {
    render(<CategoryPicker value="Pet" options={[{ id: 'mercado', label: 'Mercado' }, { id: 'Viagem', label: 'Viagem' }]} onChange={() => undefined} />);
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Mercado', 'Viagem', 'Pet']);
    expect(screen.getByRole('combobox', { name: 'Categoria' })).toHaveDisplayValue('Pet');
  });
  it('without onChange it is only a label', () => {
    render(<CategoryPicker value="moradia" />);
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.getByText('Casa')).toBeInTheDocument();
  });
});
