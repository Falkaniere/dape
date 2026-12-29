// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

const load = vi.hoisted(() => vi.fn());
const error = vi.hoisted(() => vi.fn());
vi.mock('@/server/session/load-conversation', () => ({ loadConversation: load }));
vi.mock('@/server/infra/logger-allowlist', () => ({ createLogger: () => ({ error }) }));
vi.mock('@/app/(app)/chat/conversation-body', () => ({ ConversationBody: () => <p>conversa</p> }));
import { redirect } from 'next/navigation';
import { ConversationBeside } from '@/app/(app)/now/conversation-beside';

it('shows the conversation', async () => {
  load.mockResolvedValue({ consented: true });
  render(await ConversationBeside());
  expect(screen.getByText('conversa')).toBeInTheDocument();
});
it('when it cannot be read, says so in the panel and logs no detail', async () => {
  load.mockRejectedValue(new Error('R$ 323'));
  render(await ConversationBeside());
  expect(screen.getByRole('alert')).toHaveTextContent('Não deu para abrir a conversa agora.');
  expect(error).toHaveBeenCalledWith({ route: 'now/conversation', status: 500, duration_ms: 0 });
});
it('lets the redirect to the sign-in go on', async () => {
  load.mockImplementation(async () => redirect('/sign-in'));
  await expect(ConversationBeside()).rejects.toThrow('NEXT_REDIRECT');
});
