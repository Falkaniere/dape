// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { createRef } from 'react';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MessageField } from '@/components/chat/message-field';
import type { MessageFieldHandle } from '@/components/chat/message-field';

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

  it('starts with a written message, which is only sent by the user', async () => {
    const onSend = vi.fn();
    render(<MessageField onSend={onSend} initialText="Como cubro R$ 407 em fevereiro?" />);
    expect(screen.getByLabelText('Mensagem')).toHaveValue('Como cubro R$ 407 em fevereiro?');
    expect(onSend).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    expect(onSend).toHaveBeenCalledWith('Como cubro R$ 407 em fevereiro?');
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

  it('with onAttach, the "Enviar foto, PDF ou planilha" paperclip calls the attachment and reports whether it is open', async () => {
    const onAnexar = vi.fn();
    const { rerender } = render(<MessageField onSend={vi.fn()} onAnexar={onAnexar} attachmentAberto={false} />);
    const clipe = screen.getByRole('button', { name: 'Enviar foto, PDF ou planilha' });
    expect(clipe).toHaveAttribute('aria-expanded', 'false');
    await userEvent.setup().click(clipe);
    expect(onAnexar).toHaveBeenCalledOnce();
    rerender(<MessageField onSend={vi.fn()} onAnexar={onAnexar} attachmentAberto />);
    expect(screen.getByRole('button', { name: 'Enviar foto, PDF ou planilha' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('can be started from outside: puts the beginning of a message and focuses the field', () => {
    const ref = createRef<MessageFieldHandle>();
    render(<MessageField ref={ref} onSend={vi.fn()} />);
    act(() => ref.current?.start('E se custar '));
    expect(screen.getByLabelText('Mensagem')).toHaveValue('E se custar ');
    expect(screen.getByLabelText('Mensagem')).toHaveFocus();
  });

  it('without onAttach, there is no paperclip', () => {
    render(<MessageField onSend={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Enviar foto, PDF ou planilha' })).toBeNull();
  });

  it('while waiting, field, send and paperclip are disabled, and the typed text is kept', async () => {
    const props = { onSend: vi.fn(), onAnexar: vi.fn() };
    const { rerender } = render(<MessageField {...props} />);
    await userEvent.setup().type(screen.getByLabelText('Mensagem'), 'mercado 10');
    rerender(<MessageField {...props} waiting="Lendo o documento…" />);
    expect(screen.getByLabelText('Mensagem')).toBeDisabled();
    expect(screen.getByLabelText('Mensagem')).toHaveValue('mercado 10');
    expect(screen.getByLabelText('Mensagem')).toHaveAttribute('placeholder', 'Lendo o documento…');
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Enviar foto, PDF ou planilha' })).toBeDisabled();
    rerender(<MessageField {...props} />);
    expect(screen.getByLabelText('Mensagem')).toBeEnabled();
  });
});
