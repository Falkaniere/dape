// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { WaitlistForm } from '@/components/onboarding/waitlist-form';

const answer = (status: number, body: unknown) => vi.fn<(...a: unknown[]) => Promise<Response>>(async () => new Response(JSON.stringify(body), { status }));
async function submit(send: ReturnType<typeof answer>, email: string) {
  const user = userEvent.setup();
  render(<WaitlistForm send={send as never} />);
  await user.type(screen.getByLabelText('Seu e-mail'), email);
  await user.click(screen.getByRole('button', { name: 'Entrar na lista' }));
}

it('sends the e-mail and confirms, with the focus on the confirmation', async () => {
  const send = answer(200, { ok: true });
  await submit(send, 'pessoa@exemplo.com');
  const done = await screen.findByRole('status');
  expect(done).toHaveTextContent('você está na lista');
  expect(done).toHaveTextContent('pessoa@exemplo.com');
  expect(done).toHaveFocus();
  expect(send.mock.calls[0]?.[0]).toBe('/api/waitlist');
  expect(JSON.parse((send.mock.calls[0]?.[1] as RequestInit).body as string)).toEqual({ email: 'pessoa@exemplo.com', website: '' });
});
it('an invalid e-mail does not call the server', async () => {
  const send = answer(200, {});
  await submit(send, 'sem-arroba');
  expect(send).not.toHaveBeenCalled();
  expect(screen.getByRole('alert')).toHaveTextContent('Confira o e-mail');
});
it('a refusal shows the reason and keeps the e-mail', async () => {
  await submit(answer(429, { error: { message: 'Espere um minuto.' } }), 'pessoa@exemplo.com');
  expect(await screen.findByRole('alert')).toHaveTextContent('Espere um minuto.');
  expect(screen.getByLabelText('Seu e-mail')).toHaveValue('pessoa@exemplo.com');
});
it('links to the privacy policy', () => {
  render(<WaitlistForm />);
  expect(screen.getByRole('link', { name: 'Política de privacidade' })).toHaveAttribute('href', '/privacy');
});
