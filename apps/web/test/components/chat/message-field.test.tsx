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
  it('the send button is icon-only, with an accessible name', () => {
    render(<MessageField onSend={vi.fn()} />);
    const button = screen.getByRole('button', { name: 'Enviar' });
    expect(button.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(button.textContent).toBe('');
  });

  it('with onAttach, the "Enviar foto ou PDF" paperclip calls the attachment and reports whether it is open', async () => {
    const onAnexar = vi.fn();
    const { rerender } = render(<MessageField onSend={vi.fn()} onAnexar={onAnexar} attachmentAberto={false} />);
    const clipe = screen.getByRole('button', { name: 'Enviar foto ou PDF' });
    expect(clipe).toHaveAttribute('aria-expanded', 'false');
    await userEvent.setup().click(clipe);
    expect(onAnexar).toHaveBeenCalledOnce();
    rerender(<MessageField onSend={vi.fn()} onAnexar={onAnexar} attachmentAberto />);
    expect(screen.getByRole('button', { name: 'Enviar foto ou PDF' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('the shortcuts start the sentence, keep what was typed and focus the field', async () => {
    const user = userEvent.setup();
    render(<MessageField onSend={vi.fn()} />);
    const field = screen.getByLabelText('Mensagem');
    await user.click(screen.getByRole('button', { name: 'Gastei' }));
    expect(field).toHaveValue('gastei ');
    expect(field).toHaveFocus();
    await user.type(field, '30 na padaria');
    await user.click(screen.getByRole('button', { name: 'Recebi' }));
    expect(field).toHaveValue('recebi 30 na padaria');
    await user.click(screen.getByRole('button', { name: 'E se eu comprar…' }));
    expect(field).toHaveValue('e se eu comprar 30 na padaria');
  });

  it('replaces the shortcut also when the phone capitalized the first letter', async () => {
    const user = userEvent.setup();
    render(<MessageField onSend={vi.fn()} />);
    await user.type(screen.getByLabelText('Mensagem'), 'Gastei 30 na padaria');
    await user.click(screen.getByRole('button', { name: 'Recebi' }));
    expect(screen.getByLabelText('Mensagem')).toHaveValue('recebi 30 na padaria');
  });

  it('without onAttach, there is no paperclip', () => {
    render(<MessageField onSend={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Enviar foto ou PDF' })).toBeNull();
  });

  it('while waiting, field, send, shortcuts and paperclip are disabled, and the typed text is kept', async () => {
    const props = { onSend: vi.fn(), onAnexar: vi.fn() };
    const { rerender } = render(<MessageField {...props} />);
    await userEvent.setup().type(screen.getByLabelText('Mensagem'), 'mercado 10');
    rerender(<MessageField {...props} waiting="Lendo o documento…" />);
    expect(screen.getByLabelText('Mensagem')).toBeDisabled();
    expect(screen.getByLabelText('Mensagem')).toHaveValue('mercado 10');
    expect(screen.getByLabelText('Mensagem')).toHaveAttribute('placeholder', 'Lendo o documento…');
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Enviar foto ou PDF' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Gastei' })).toBeDisabled();
    rerender(<MessageField {...props} />);
    expect(screen.getByLabelText('Mensagem')).toBeEnabled();
  });
});
