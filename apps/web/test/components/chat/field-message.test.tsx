// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FieldMessage } from '@/components/chat/field-message';

describe('FieldMessage', () => {
  it('envia o texto aparado e limpa o campo', async () => {
    const toSend = vi.fn();
    const user = userEvent.setup();
    render(<FieldMessage toSend={toSend} />);
    await user.type(screen.getByLabelText('Mensagem'), '  mercado 84,90 ');
    await user.click(screen.getByRole('button', { name: 'Enviar' }));
    expect(toSend).toHaveBeenCalledWith('mercado 84,90');
    expect(screen.getByLabelText('Mensagem')).toHaveValue('');
  });

  it('empty or disabled does not send', async () => {
    const toSend = vi.fn();
    const { rerender } = render(<FieldMessage toSend={toSend} />);
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled();
    rerender(<FieldMessage toSend={toSend} disabled />);
    await userEvent.setup().type(screen.getByLabelText('Mensagem'), 'oi');
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled();
    expect(toSend).not.toHaveBeenCalled();
  });

  it('limita o tamanho a 2.000 caracteres', () => {
    render(<FieldMessage toSend={vi.fn()} />);
    expect(screen.getByLabelText('Mensagem')).toHaveAttribute('maxlength', '2000');
  });
  it('the send button is icon-only, with an accessible name', () => {
    render(<FieldMessage toSend={vi.fn()} />);
    const button = screen.getByRole('button', { name: 'Enviar' });
    expect(button.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(button.textContent).toBe('');
  });

  it('with onAttach, the "Enviar foto ou PDF" paperclip calls the attachment and reports whether it is open', async () => {
    const toAttach = vi.fn();
    const { rerender } = render(<FieldMessage toSend={vi.fn()} toAttach={toAttach} attachmentOpen={false} />);
    const clip = screen.getByRole('button', { name: 'Enviar foto ou PDF' });
    expect(clip).toHaveAttribute('aria-expanded', 'false');
    await userEvent.setup().click(clip);
    expect(toAttach).toHaveBeenCalledOnce();
    rerender(<FieldMessage toSend={vi.fn()} toAttach={toAttach} attachmentOpen />);
    expect(screen.getByRole('button', { name: 'Enviar foto ou PDF' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('without onAttach, there is no paperclip', () => {
    render(<FieldMessage toSend={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Enviar foto ou PDF' })).toBeNull();
  });
});
