// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ConversationPanel } from '@/components/chat/conversation-panel';

const wide = (matches: boolean) => vi.stubGlobal('matchMedia', () => ({ matches, addEventListener: () => undefined, removeEventListener: () => undefined }));
afterEach(() => vi.unstubAllGlobals());

it('beside Agora, a region with its name and the conversation', () => {
  wide(true);
  render(<ConversationPanel open><p>mensagens</p></ConversationPanel>);
  expect(screen.getByRole('complementary', { name: 'Conversa' })).toContainElement(screen.getByText('mensagens'));
});
it('on a phone the conversation is not in the page', () => {
  wide(false);
  render(<ConversationPanel open><p>mensagens</p></ConversationPanel>);
  expect(screen.queryByText('mensagens')).not.toBeInTheDocument();
});
it('is where the tour shows the Conversa on a computer', () => {
  wide(true);
  render(<ConversationPanel open><p>mensagens</p></ConversationPanel>);
  expect(screen.getByRole('complementary', { name: 'Conversa' })).toHaveAttribute('data-tour', 'chat');
});
it('closed, it is out of the screen and the conversation is not even mounted', () => {
  wide(true);
  const { rerender } = render(<ConversationPanel open={false}><p>mensagens</p></ConversationPanel>);
  expect(screen.queryByText('mensagens')).not.toBeInTheDocument();
  rerender(<ConversationPanel open><p>mensagens</p></ConversationPanel>);
  rerender(<ConversationPanel open={false}><p>mensagens</p></ConversationPanel>);
  // Opened once: what was typed is kept while it is closed.
  expect(screen.getByText('mensagens').closest('aside')?.className).not.toMatch(/lg:flex/);
});
