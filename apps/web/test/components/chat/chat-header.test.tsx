// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { ChatHeader } from '@/components/chat/chat-header';
import { reais } from '../../fixtures/now-snapshot';

it('goes back to Agora and says how much still fits', () => {
  const { container } = render(<ChatHeader left={reais(323)} />);
  expect(screen.getByRole('link', { name: 'Voltar para Agora' })).toHaveAttribute('href', '/now');
  expect(container).toHaveTextContent('Ainda cabem R$ 323');
});
it('above the ceiling, the words say it, not only the color', () => {
  const { container } = render(<ChatHeader left={reais(-407)} />);
  expect(container).toHaveTextContent('R$ 407 acima do teto');
});
it('without the number, it shows none', () => {
  const { container } = render(<ChatHeader left={null} />);
  expect(container).not.toHaveTextContent('R$');
});
