// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DeleteProfile } from '@/components/settings/delete-profile';
import type { Authenticator, SignOut } from '@/client/authenticator';

const authenticator = (): Authenticator & SignOut => ({ signOut: vi.fn(async () => undefined), sendCode: vi.fn(async () => ({ ok: true as const })), verifyCode: vi.fn(async () => ({ ok: true as const })) });
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

describe('ExcluirConta', () => {
  it('only enables sending the code after typing "excluir"', async () => {
    const user = userEvent.setup();
    render(<DeleteProfile email="a@b.com" authenticator={authenticator()} />);
    expect(screen.getByRole('button', { name: 'Enviar código para meu e-mail' })).toBeDisabled();
    await user.type(screen.getByLabelText(/Digite "excluir"/), 'Excluir');
    expect(screen.getByRole('button', { name: 'Enviar código para meu e-mail' })).toBeEnabled();
  });

  it('full flow: asks for the code by account e-mail, confirms with 6 digits and signs out', async () => {
    const aut = authenticator();
    const send = vi.fn<typeof fetch>(async () => json(200, { ok: true }));
    const onDelete = vi.fn();
    const user = userEvent.setup();
    render(<DeleteProfile email="a@b.com" authenticator={aut} send={send} onDelete={onDelete} />);
    await user.type(screen.getByLabelText(/Digite "excluir"/), 'excluir');
    await user.click(screen.getByRole('button', { name: 'Enviar código para meu e-mail' }));
    expect(aut.sendCode).toHaveBeenCalledWith('a@b.com');
    const field = await screen.findByLabelText(/Código de 6 dígitos/);
    expect(screen.getByRole('button', { name: 'Excluir tudo e sair' })).toBeDisabled();
    await user.type(field, '12a3456');
    expect(field).toHaveValue('123456');
    await user.click(screen.getByRole('button', { name: 'Excluir tudo e sair' }));
    const [url, init] = send.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/profile/delete');
    expect(JSON.parse(init.body as string)).toEqual({ confirmation: 'excluir', code: '123456' });
    expect(onDelete).toHaveBeenCalled();
    expect(aut.signOut).toHaveBeenCalledOnce();
  });

  it('a wrong code shows the notice and does not sign out', async () => {
    const onDelete = vi.fn();
    const user = userEvent.setup();
    render(<DeleteProfile email="a@b.com" authenticator={authenticator()} onDelete={onDelete} send={vi.fn(async () => json(403, { error: { message: 'Esse código não confere ou já venceu. Peça um novo.' } }))} />);
    await user.type(screen.getByLabelText(/Digite "excluir"/), 'excluir');
    await user.click(screen.getByRole('button', { name: 'Enviar código para meu e-mail' }));
    await user.type(await screen.findByLabelText(/Código de 6 dígitos/), '000000');
    await user.click(screen.getByRole('button', { name: 'Excluir tudo e sair' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('não confere');
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('a failure to send the code shows up as an alert', async () => {
    const aut: Authenticator & SignOut = { signOut: async () => undefined, sendCode: async () => ({ ok: false, message: 'Não deu para enviar o código agora.' }), verifyCode: async () => ({ ok: true }) };
    const user = userEvent.setup();
    render(<DeleteProfile email="a@b.com" authenticator={aut} />);
    await user.type(screen.getByLabelText(/Digite "excluir"/), 'excluir');
    await user.click(screen.getByRole('button', { name: 'Enviar código para meu e-mail' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não deu para enviar');
  });
});
