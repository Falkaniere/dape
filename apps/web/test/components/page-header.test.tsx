// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { PageHeader } from '@/components/page-header';

it('says where the user is and how to go back, with a touch target of 44 px', () => {
  render(<PageHeader title="Seu dinheiro" back={{ href: '/now', label: 'Voltar para Agora' }}><p>extra</p></PageHeader>);
  expect(screen.getByRole('heading', { level: 1, name: 'Seu dinheiro' })).toBeInTheDocument();
  const back = screen.getByRole('link', { name: 'Voltar para Agora' });
  expect(back).toHaveAttribute('href', '/now');
  expect(back.className).toContain('size-11');
  expect(screen.getByText('extra')).toBeInTheDocument();
});
