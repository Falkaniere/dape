// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DesbloquearPdf } from '@/componentes/documentos/desbloquear-pdf';

const bytes = new Uint8Array([1, 2, 3]);
afterEach(() => vi.unstubAllGlobals());

describe('DesbloquearPdf', () => {
  it('senha certa devolve o PDF desbloqueado e apaga a senha do campo', async () => {
    const livre = new Uint8Array([9]);
    const desbloquear = vi.fn(async () => ({ tipo: 'ok' as const, bytes: livre, paginas: 1 }));
    const aoDesbloquear = vi.fn();
    const user = userEvent.setup();
    render(<DesbloquearPdf bytes={bytes} aoDesbloquear={aoDesbloquear} desbloquear={desbloquear} />);
    await user.type(screen.getByLabelText('Senha do PDF'), 'minha-senha');
    await user.click(screen.getByRole('button', { name: 'Desbloquear' }));
    expect(desbloquear).toHaveBeenCalledWith(bytes, 'minha-senha');
    expect(aoDesbloquear).toHaveBeenCalledWith(livre);
    expect(screen.getByLabelText('Senha do PDF')).toHaveValue('');
  });

  it('senha errada: "não confere", nenhuma requisição e senha apagada', async () => {
    const fetchEspiao = vi.fn();
    vi.stubGlobal('fetch', fetchEspiao);
    const user = userEvent.setup();
    render(<DesbloquearPdf bytes={bytes} aoDesbloquear={vi.fn()} desbloquear={async () => ({ tipo: 'senha_errada' })} />);
    await user.type(screen.getByLabelText('Senha do PDF'), 'errada');
    await user.click(screen.getByRole('button', { name: 'Desbloquear' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('A senha não confere');
    expect(screen.getByLabelText('Senha do PDF')).toHaveValue('');
    expect(fetchEspiao).not.toHaveBeenCalled();
  });

  it('o campo é do tipo password, sem autocompletar, e o botão só habilita com senha', async () => {
    render(<DesbloquearPdf bytes={bytes} aoDesbloquear={vi.fn()} desbloquear={vi.fn()} />);
    expect(screen.getByLabelText('Senha do PDF')).toHaveAttribute('type', 'password');
    expect(screen.getByLabelText('Senha do PDF')).toHaveAttribute('autocomplete', 'off');
    expect(screen.getByRole('button', { name: 'Desbloquear' })).toBeDisabled();
  });

  it('PDF ilegível mostra erro genérico (sem a senha)', async () => {
    const user = userEvent.setup();
    render(<DesbloquearPdf bytes={bytes} aoDesbloquear={vi.fn()} desbloquear={async () => ({ tipo: 'erro' })} />);
    await user.type(screen.getByLabelText('Senha do PDF'), 'xyz');
    await user.click(screen.getByRole('button', { name: 'Desbloquear' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não consegui abrir esse PDF.');
  });
});
