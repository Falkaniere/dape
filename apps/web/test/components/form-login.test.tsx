// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FormLogin } from '@/components/login/form-login';
import type { Authenticator } from '@/client/authenticator';

function authenticatorFalse(about: Partial<Authenticator> = {}): Authenticator {
  return {
    sendCode: vi.fn(async () => ({ ok: true as const })),
    verifyCode: vi.fn(async () => ({ ok: true as const })),
    ...about,
  };
}

async function goForCode(auth: Authenticator, onSuccess = vi.fn()) {
  const user = userEvent.setup();
  render(<FormLogin authenticator={auth} onSuccess={onSuccess} />);
  await user.type(screen.getByLabelText('Seu e-mail'), 'person@example.com');
  await user.click(screen.getByRole('button', { name: 'Enviar código' }));
  return { user, onSuccess };
}

describe('FormLogin', () => {
  it('each step has its title', async () => {
    const auth = authenticatorFalse();
    const user = userEvent.setup();
    render(<FormLogin authenticator={auth} onSuccess={vi.fn()} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Comece seu mapa' })).toBeInTheDocument();
    await user.type(screen.getByLabelText('Seu e-mail'), 'person@example.com');
    await user.click(screen.getByRole('button', { name: 'Enviar código' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Confira seu e-mail' })).toBeInTheDocument();
  });

  it('"Usar outro e-mail" goes back to the email step', async () => {
    const auth = authenticatorFalse();
    const { user } = await goForCode(auth);
    await user.click(await screen.findByRole('button', { name: 'Usar outro e-mail' }));
    expect(screen.getByLabelText('Seu e-mail')).toBeInTheDocument();
  });

  it('starts by asking for the email and sends the code', async () => {
    const auth = authenticatorFalse();
    await goForCode(auth);
    expect(auth.sendCode).toHaveBeenCalledWith('person@example.com');
    expect(await screen.findByLabelText('Código de 6 números')).toBeInTheDocument();
  });

  it('an invalid email does not call the server', async () => {
    const auth = authenticatorFalse();
    const user = userEvent.setup();
    render(<FormLogin authenticator={auth} onSuccess={vi.fn()} />);
    await user.type(screen.getByLabelText('Seu e-mail'), 'without-arroba');
    await user.click(screen.getByRole('button', { name: 'Enviar código' }));
    expect(auth.sendCode).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Confira o e-mail');
  });

  it('validates the code format (6 digits) BEFORE sending', async () => {
    const auth = authenticatorFalse();
    const { user } = await goForCode(auth);
    await user.type(await screen.findByLabelText('Código de 6 números'), '123');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(auth.verifyCode).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('O código tem 6 números.');
  });

  it('a 6-digit code is sent and leads to the app', async () => {
    const auth = authenticatorFalse();
    const { user, onSuccess } = await goForCode(auth);
    await user.type(await screen.findByLabelText('Código de 6 números'), '123456');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(auth.verifyCode).toHaveBeenCalledWith('person@example.com', '123456');
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });

  it('a wrong code shows the server message and does not get in', async () => {
    const auth = authenticatorFalse({ verifyCode: vi.fn(async () => ({ ok: false as const, message: 'Esse código não confere ou venceu.' })) });
    const { user, onSuccess } = await goForCode(auth);
    await user.type(await screen.findByLabelText('Código de 6 números'), '000000');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Esse código não confere ou venceu.');
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it('a failure to send the code shows the error and stays on the email step', async () => {
    const auth = authenticatorFalse({ sendCode: vi.fn(async () => ({ ok: false as const, message: 'Não deu para enviar agora.' })) });
    await goForCode(auth);
    expect(await screen.findByRole('alert')).toHaveTextContent('Não deu para enviar agora.');
    expect(screen.queryByLabelText('Código de 6 números')).not.toBeInTheDocument();
  });
});
