// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { categoryOptions } from '@/categories';
import { LineCategory } from '@/components/documents/line-category';

describe('LineCategory', () => {
  it('shows the suggestion and changes it in two taps', async () => {
    const onCategory = vi.fn();
    render(<LineCategory line="Posto" category="lazer" options={categoryOptions()} onCategory={onCategory} />);
    await userEvent.click(screen.getByRole('button', { name: 'Trocar categoria de Posto: Lazer' }));
    await userEvent.selectOptions(screen.getByLabelText('Categoria de Posto'), 'transporte');
    expect(onCategory).toHaveBeenCalledWith('transporte');
    expect(screen.getByRole('button', { name: /Trocar categoria/ })).toBeInTheDocument();
  });
  it('without a suggestion says there is no category', () => {
    render(<LineCategory line="X" category={null} options={categoryOptions()} onCategory={() => undefined} />);
    expect(screen.getByRole('button', { name: 'Trocar categoria de X: Sem categoria' })).toBeInTheDocument();
  });
});
