// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SignInForm } from '@/components/sign-in/sign-in-form';
import type { Authenticator } from '@/client/authenticator';

function fakeAuthenticator(over: Partial<Authenticator> = {}): Authenticator {
  return {
    sendCode: vi.fn(async () => ({ ok: true as const })),
    verifyCode: vi.fn(async () => ({ ok: true as const })),
    ...over,
  };
}

async function goToCode(auth: Authenticator, onSuccess = vi.fn()) {
  const user = userEvent.setup();
  render(<SignInForm authenticator={auth} onSuccess={onSuccess} />);
  await user.type(screen.getByLabelText('Seu e-mail'), 'pessoa@exemplo.com');
  await user.click(screen.getByRole('button', { name: 'Enviar código' }));
  return { user, onSuccess };
}

describe('FormularioEntrar', () => {
  it('each step has its own title', async () => {
    const auth = fakeAuthenticator();
    const user = userEvent.setup();
    render(<SignInForm authenticator={auth} onSuccess={vi.fn()} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Crie sua conta' })).toBeInTheDocument();
    await user.type(screen.getByLabelText('Seu e-mail'), 'pessoa@exemplo.com');
    await user.click(screen.getByRole('button', { name: 'Enviar código' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Confira seu e-mail' })).toBeInTheDocument();
  });

  it('switches between creating an account and signing in, keeping the typed e-mail', async () => {
    const user = userEvent.setup();
    render(<SignInForm authenticator={fakeAuthenticator()} onSuccess={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Criar conta' })).toHaveAttribute('aria-pressed', 'true');
    await user.type(screen.getByLabelText('Seu e-mail'), 'pessoa@exemplo.com');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Que bom te ver de novo' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Entrar' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Seu e-mail')).toHaveValue('pessoa@exemplo.com');
  });

  it('by invitation only, there is no account to create here and the waitlist is one tap away', () => {
    render(<SignInForm authenticator={fakeAuthenticator()} onSuccess={vi.fn()} inviteOnly />);
    expect(screen.getByRole('heading', { level: 1, name: 'Entre no dápé' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Criar conta' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ainda não tenho convite' })).toHaveAttribute('href', '/onboarding');
  });

  it('opens in the returning mode when asked to', () => {
    render(<SignInForm authenticator={fakeAuthenticator()} onSuccess={vi.fn()} initialMode="returning" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Que bom te ver de novo' })).toBeInTheDocument();
  });

  it('"Usar outro e-mail" goes back to the e-mail step', async () => {
    const auth = fakeAuthenticator();
    const { user } = await goToCode(auth);
    await user.click(await screen.findByRole('button', { name: 'Usar outro e-mail' }));
    expect(screen.getByLabelText('Seu e-mail')).toBeInTheDocument();
  });

  it('starts by asking for the e-mail and sends the code', async () => {
    const auth = fakeAuthenticator();
    await goToCode(auth);
    expect(auth.sendCode).toHaveBeenCalledWith('pessoa@exemplo.com');
    expect(await screen.findByLabelText('Código de 6 números')).toBeInTheDocument();
  });

  it('an invalid e-mail does not call the server', async () => {
    const auth = fakeAuthenticator();
    const user = userEvent.setup();
    render(<SignInForm authenticator={auth} onSuccess={vi.fn()} />);
    await user.type(screen.getByLabelText('Seu e-mail'), 'sem-arroba');
    await user.click(screen.getByRole('button', { name: 'Enviar código' }));
    expect(auth.sendCode).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Confira o e-mail');
  });

  it('validates the code format (6 digits) BEFORE sending', async () => {
    const auth = fakeAuthenticator();
    const { user } = await goToCode(auth);
    await user.type(await screen.findByLabelText('Código de 6 números'), '123');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(auth.verifyCode).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('O código tem 6 números.');
  });

  it('a 6-digit code is sent and leads into the app', async () => {
    const auth = fakeAuthenticator();
    const { user, onSuccess } = await goToCode(auth);
    await user.type(await screen.findByLabelText('Código de 6 números'), '123456');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(auth.verifyCode).toHaveBeenCalledWith('pessoa@exemplo.com', '123456');
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });

  it('a wrong code shows the server message and does not sign in', async () => {
    const auth = fakeAuthenticator({ verifyCode: vi.fn(async () => ({ ok: false as const, message: 'Esse código não confere ou venceu.' })) });
    const { user, onSuccess } = await goToCode(auth);
    await user.type(await screen.findByLabelText('Código de 6 números'), '000000');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Esse código não confere ou venceu.');
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it('a failure to send the code shows the error and stays on the e-mail step', async () => {
    const auth = fakeAuthenticator({ sendCode: vi.fn(async () => ({ ok: false as const, message: 'Não deu para enviar agora.' })) });
    await goToCode(auth);
    expect(await screen.findByRole('alert')).toHaveTextContent('Não deu para enviar agora.');
    expect(screen.queryByLabelText('Código de 6 números')).not.toBeInTheDocument();
  });
});
