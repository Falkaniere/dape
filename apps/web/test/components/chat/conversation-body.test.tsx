// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { ConversationBody } from '@/app/(app)/chat/conversation-body';

beforeEach(() => { Element.prototype.scrollIntoView = vi.fn(); });

it('before the consent, asks for it and has no message field', () => {
  render(<ConversationBody loaded={{ consented: false, terms: 'Texto do termo', version: 'v1' }} />);
  expect(screen.getByText('Texto do termo')).toBeInTheDocument();
  expect(screen.queryByLabelText('Mensagem')).not.toBeInTheDocument();
});
it('with it, the messages, the field and the attachment', () => {
  render(<ConversationBody loaded={{ consented: true, messages: [{ id: 'm1', role: 'user', text: 'mercado 84,90', cards: [] }], paymentMethods: [], categoryOptions: [], left: null, dueMonth: null }} />);
  expect(screen.getByText('mercado 84,90')).toBeInTheDocument();
  expect(screen.getByLabelText('Mensagem')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Enviar foto, PDF ou planilha' })).toBeInTheDocument();
});
