// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CampoMensagem } from '@/componentes/conversa/campo-mensagem';

describe('CampoMensagem', () => {
  it('envia o texto aparado e limpa o campo', async () => {
    const aoEnviar = vi.fn();
    const user = userEvent.setup();
    render(<CampoMensagem aoEnviar={aoEnviar} />);
    await user.type(screen.getByLabelText('Mensagem'), '  mercado 84,90 ');
    await user.click(screen.getByRole('button', { name: 'Enviar' }));
    expect(aoEnviar).toHaveBeenCalledWith('mercado 84,90');
    expect(screen.getByLabelText('Mensagem')).toHaveValue('');
  });

  it('vazio ou desabilitado não envia', async () => {
    const aoEnviar = vi.fn();
    const { rerender } = render(<CampoMensagem aoEnviar={aoEnviar} />);
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled();
    rerender(<CampoMensagem aoEnviar={aoEnviar} desabilitado />);
    await userEvent.setup().type(screen.getByLabelText('Mensagem'), 'oi');
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled();
    expect(aoEnviar).not.toHaveBeenCalled();
  });

  it('limita o tamanho a 2.000 caracteres', () => {
    render(<CampoMensagem aoEnviar={vi.fn()} />);
    expect(screen.getByLabelText('Mensagem')).toHaveAttribute('maxlength', '2000');
  });
  it('o botão de enviar é só ícone, com nome acessível', () => {
    render(<CampoMensagem aoEnviar={vi.fn()} />);
    const botao = screen.getByRole('button', { name: 'Enviar' });
    expect(botao.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(botao.textContent).toBe('');
  });

  it('com aoAnexar, o clipe "Enviar foto ou PDF" chama o anexo e informa se está aberto', async () => {
    const aoAnexar = vi.fn();
    const { rerender } = render(<CampoMensagem aoEnviar={vi.fn()} aoAnexar={aoAnexar} anexoAberto={false} />);
    const clipe = screen.getByRole('button', { name: 'Enviar foto ou PDF' });
    expect(clipe).toHaveAttribute('aria-expanded', 'false');
    await userEvent.setup().click(clipe);
    expect(aoAnexar).toHaveBeenCalledOnce();
    rerender(<CampoMensagem aoEnviar={vi.fn()} aoAnexar={aoAnexar} anexoAberto />);
    expect(screen.getByRole('button', { name: 'Enviar foto ou PDF' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('sem aoAnexar, não há clipe', () => {
    render(<CampoMensagem aoEnviar={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Enviar foto ou PDF' })).toBeNull();
  });
});
