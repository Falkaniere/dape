// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
const refresh = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
import { InvitesPanel } from '@/components/invites/invites-panel';

const entries = [
  { email: 'espera@x.com', joinedAt: '2027-01-02T01:00:00.000Z', invitedAt: null },
  { email: 'liberado@x.com', joinedAt: '2027-01-02T15:00:00.000Z', invitedAt: '2027-01-03T15:00:00.000Z' },
];
const ok = () => vi.fn<(...a: unknown[]) => Promise<Response>>(async () => new Response('{"ok":true}', { status: 200 }));
const sent = (send: ReturnType<typeof ok>) => {
  const init = send.mock.calls[0]?.[1] as RequestInit;
  return { url: send.mock.calls[0]?.[0], method: init.method, body: JSON.parse(init.body as string) as unknown };
};
beforeEach(() => refresh.mockClear());

it('separates who waits from who was invited, with the day in São Paulo', () => {
  render(<InvitesPanel entries={entries} />);
  const waiting = screen.getByRole('region', { name: 'Esperando (1)' });
  expect(within(waiting).getByText('espera@x.com')).toBeInTheDocument();
  expect(within(waiting).getByText(/1 de jan/)).toBeInTheDocument();
  const invited = screen.getByRole('region', { name: 'Liberados que ainda não entraram (1)' });
  expect(within(invited).getByRole('link', { name: 'Avisar liberado@x.com por e-mail' })).toHaveAttribute('href', expect.stringMatching(/^mailto:liberado%40x\.com\?/));
});
it('invites who is waiting and reads the list again', async () => {
  const send = ok();
  render(<InvitesPanel entries={entries} send={send as never} />);
  await userEvent.click(screen.getByRole('button', { name: 'Liberar acesso de espera@x.com' }));
  expect(sent(send)).toEqual({ url: '/api/invites', method: 'POST', body: { email: 'espera@x.com' } });
  expect(screen.getByRole('status')).toHaveTextContent('espera@x.com já pode entrar');
  expect(refresh).toHaveBeenCalledTimes(1);
});
it('invites an e-mail that is not on the list', async () => {
  const send = ok();
  render(<InvitesPanel entries={[]} send={send as never} />);
  await userEvent.type(screen.getByLabelText('Convidar um e-mail'), 'Nova@x.com');
  await userEvent.click(screen.getByRole('button', { name: 'Liberar acesso' }));
  expect(sent(send).body).toEqual({ email: 'nova@x.com' });
  expect(screen.getByLabelText('Convidar um e-mail')).toHaveValue('');
});
it('cancels an invitation', async () => {
  const send = ok();
  render(<InvitesPanel entries={entries} send={send as never} />);
  await userEvent.click(screen.getByRole('button', { name: 'Cancelar convite liberado@x.com' }));
  expect(sent(send)).toMatchObject({ method: 'DELETE', body: { email: 'liberado@x.com' } });
});
it('a failure shows the reason and does not refresh', async () => {
  const send = vi.fn(async () => { throw new TypeError('offline'); });
  render(<InvitesPanel entries={entries} send={send as never} />);
  await userEvent.click(screen.getByRole('button', { name: 'Tirar da lista espera@x.com' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Sem conexão');
  expect(refresh).not.toHaveBeenCalled();
});
