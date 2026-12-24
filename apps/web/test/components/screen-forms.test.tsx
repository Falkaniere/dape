// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => undefined }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { ScreenForms } from '@/components/accounts/screen-forms';

describe('ScreenForms', () => {
  it('registers accounts and cards; bills are added at the top of the screen', () => {
    render(<ScreenForms paymentMethods={[]} />);
    expect(screen.getByText('Cadastrar conta ou cartão')).toBeInTheDocument();
    expect(screen.queryByRole('form', { name: 'Nova conta a pagar', hidden: true })).toBeNull();
  });
  it('leads to the guided steps, the only place that registers income and debts', () => {
    render(<ScreenForms paymentMethods={[]} />);
    expect(screen.getByRole('link', { name: 'Cadastrar renda e dívidas' })).toHaveAttribute('href', '/first-run');
  });
});
