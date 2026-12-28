// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { categoryOptions } from '@/categories';
import { CategoryField } from '@/components/category-field';

const options = categoryOptions(['Viagem']);

describe('CategoryField', () => {
  it('starts without a category, never guessing one, and reports the choice', async () => {
    const onChange = vi.fn();
    render(<CategoryField options={options} value={null} onChange={onChange} />);
    expect(screen.getByLabelText('Categoria')).toHaveDisplayValue('Sem categoria');
    await userEvent.selectOptions(screen.getByLabelText('Categoria'), 'Viagem');
    expect(onChange).toHaveBeenCalledWith('Viagem');
  });
  it('creates a category with the button, Enter or leaving the field, once', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<CategoryField options={options} value="mercado" onChange={onChange} />);
    for (const finish of ['button', 'enter', 'blur']) {
      onChange.mockClear();
      await user.selectOptions(screen.getByLabelText('Categoria'), 'Nova categoria…');
      await user.type(screen.getByLabelText('Nome da nova categoria'), 'Pet');
      if (finish === 'button') await user.click(screen.getByRole('button', { name: 'Usar' }));
      else if (finish === 'enter') await user.keyboard('{Enter}');
      else await user.tab();
      expect(onChange.mock.calls).toEqual([['Pet']]);
    }
  });
  it('another spelling of an existing category picks it, and a name that is not one is refused', async () => {
    const onChange = vi.fn();
    render(<CategoryField options={options} value={null} onChange={onChange} />);
    await userEvent.selectOptions(screen.getByLabelText('Categoria'), 'Nova categoria…');
    await userEvent.type(screen.getByLabelText('Nome da nova categoria'), 'sem categoria{Enter}');
    expect(screen.getByRole('alert')).toHaveTextContent('Escolha outro');
    await userEvent.clear(screen.getByLabelText('Nome da nova categoria'));
    await userEvent.type(screen.getByLabelText('Nome da nova categoria'), 'VIAGEM{Enter}');
    expect(onChange.mock.calls).toEqual([['Viagem']]);
  });
});
