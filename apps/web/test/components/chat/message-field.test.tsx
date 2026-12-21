// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MessageField } from '@/components/chat/message-field';

describe('CampoMensagem', () => {
  it('envia o texto aparado e limpa o campo', async () => {
    const onSend = vi.fn();
    const user = userEvent.setup();
    render(<MessageField onSend={onSend} />);
    await user.type(screen.getByLabelText('Mensagem'), '  mercado 84,90 ');
    await user.click(screen.getByRole('button', { name: 'Enviar' }));
    expect(onSend).toHaveBeenCalledWith('mercado 84,90');
    expect(screen.getByLabelText('Mensagem')).toHaveValue('');
  });

  it('empty or disabled does not send', async () => {
    const onSend = vi.fn();
    const { rerender } = render(<MessageField onSend={onSend} />);
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled();
    rerender(<MessageField onSend={onSend} disabled />);
    await userEvent.setup().type(screen.getByLabelText('Mensagem'), 'oi');
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled();
    expect(onSend).not.toHaveBeenCalled();
  });

  it('limita o tamanho a 2.000 caracteres', () => {
    render(<MessageField onSend={vi.fn()} />);
    expect(screen.getByLabelText('Mensagem')).toHaveAttribute('maxlength', '2000');
  });
});
