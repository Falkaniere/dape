// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ConversationPanel } from '@/components/chat/conversation-panel';

const wide = (matches: boolean) => vi.stubGlobal('matchMedia', () => ({ matches, addEventListener: () => undefined, removeEventListener: () => undefined }));
afterEach(() => vi.unstubAllGlobals());

it('beside Agora, a region with its name and the conversation', () => {
  wide(true);
  render(<ConversationPanel><p>mensagens</p></ConversationPanel>);
  expect(screen.getByRole('complementary', { name: 'Conversa' })).toContainElement(screen.getByText('mensagens'));
});
it('on a phone the conversation is not in the page', () => {
  wide(false);
  render(<ConversationPanel><p>mensagens</p></ConversationPanel>);
  expect(screen.queryByText('mensagens')).not.toBeInTheDocument();
});
it('is where the tour shows the Conversa on a computer', () => {
  wide(true);
  render(<ConversationPanel><p>mensagens</p></ConversationPanel>);
  expect(screen.getByRole('complementary', { name: 'Conversa' })).toHaveAttribute('data-tour', 'chat');
});
