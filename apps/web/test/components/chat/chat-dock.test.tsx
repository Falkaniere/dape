// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const path = vi.hoisted(() => ({ current: '/now' }));
vi.mock('next/navigation', () => ({ usePathname: () => path.current }));
import { ChatDockProvider, ChatDockToggle, ConversationDock } from '@/components/chat/chat-dock';

beforeEach(() => { path.current = '/now'; vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => undefined, removeEventListener: () => undefined })); });
afterEach(() => vi.unstubAllGlobals());

const page = () => (
  <ChatDockProvider>
    <ChatDockToggle />
    <ConversationDock><p>mensagens</p></ConversationDock>
  </ChatDockProvider>
);

describe('chat dock', () => {
  it('is open beside Agora and can be closed', async () => {
    render(page());
    expect(screen.getByRole('complementary', { name: 'Conversa' })).toContainElement(screen.getByText('mensagens'));
    await userEvent.click(screen.getByRole('button', { name: 'Fechar conversa' }));
    expect(screen.getByRole('button', { name: 'Abrir conversa' })).toHaveAttribute('aria-expanded', 'false');
  });
  it('on the other screens it waits to be opened, and stays open going from one to another', async () => {
    path.current = '/outlook';
    const { rerender } = render(page());
    expect(screen.queryByText('mensagens')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Abrir conversa' }));
    path.current = '/bills';
    rerender(page());
    expect(screen.getByText('mensagens')).toBeInTheDocument();
  });
  it.each(['/chat', '/documents/x'])('%s already is the Conversa: no panel and no button', (href) => {
    path.current = href;
    render(page());
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByText('mensagens')).not.toBeInTheDocument();
  });
});
