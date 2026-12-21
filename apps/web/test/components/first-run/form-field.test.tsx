// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FormError, FormField, SelectField } from '@/components/first-run/form-field';

describe('first-run fields', () => {
  it('ties label and hint to a required input', () => {
    render(<FormField id="x" label="Juros" hint="Está na fatura." />);
    expect(screen.getByLabelText('Juros')).toBeRequired();
    expect(screen.getByLabelText('Juros')).toHaveAccessibleDescription('Está na fatura.');
  });
  it('the select reports the chosen value', async () => {
    const onChange = vi.fn();
    render(<SelectField id="s" label="Tipo" value="a" onChange={onChange}><option value="a">A</option><option value="b">B</option></SelectField>);
    await userEvent.selectOptions(screen.getByLabelText('Tipo'), 'b');
    expect(onChange).toHaveBeenCalledWith('b');
  });
  it('the error only exists when there is a message', () => {
    const { rerender } = render(<FormError message={null} />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    rerender(<FormError message="Ops" />);
    expect(screen.getByRole('alert')).toHaveTextContent('Ops');
  });
});
