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
});
