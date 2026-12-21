// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { Consent } from '@/app/(app)/chat/consent';

describe('Consentimento', () => {
  it('shows the terms and only enables the button after acceptance', async () => {
    const user = userEvent.setup();
    render(<Consent terms="Texto do termo" version="v1" send={vi.fn() as never} />);
    expect(screen.getByText('Texto do termo')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Aceitar e continuar' })).toBeDisabled();
    await user.click(screen.getByRole('checkbox'));
    expect(screen.getByRole('button', { name: 'Aceitar e continuar' })).toBeEnabled();
  });
  it('sends the terms version to the consent route', async () => {
    const send = vi.fn(async () => new Response('{"ok":true}', { status: 200 }));
    const user = userEvent.setup();
    render(<Consent terms="t" version="v1" send={send as never} />);
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Aceitar e continuar' }));
    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/ai/consent');
    expect(JSON.parse(init.body as string)).toEqual({ version: 'v1' });
  });
  it('oferece o caminho manual', () => {
    render(<Consent terms="t" version="v1" send={vi.fn() as never} />);
    expect(screen.getByRole('link', { name: /Lance manualmente em Contas/ })).toHaveAttribute('href', '/accounts');
  });
  it('a server error shows up as an alert', async () => {
    const send = vi.fn(async () => new Response('{"error":{"message":"Esse termo mudou."}}', { status: 422 }));
    const user = userEvent.setup();
    render(<Consent terms="t" version="v0" send={send as never} />);
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Aceitar e continuar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Esse termo mudou.');
  });
});
