// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { AiConsent } from '@/components/settings/ai-consent';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const WITHDRAW = { name: 'Retirar o aceite' };

describe('AiConsent', () => {
  it('shows the terms and withdraws the acceptance', async () => {
    const send = vi.fn<typeof fetch>(async () => json(200, { ok: true }));
    const user = userEvent.setup();
    render(<AiConsent terms="Texto do termo" consented send={send} />);
    expect(screen.getByText('Texto do termo')).toBeInTheDocument();
    await user.click(screen.getByRole('button', WITHDRAW));
    expect(send).toHaveBeenCalledWith('/api/ai/consent', { method: 'DELETE' });
    expect(await screen.findByRole('status')).toHaveTextContent('Aceite retirado.');
    expect(screen.getByRole('status')).toHaveFocus();
    expect(screen.queryByRole('button', WITHDRAW)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ler e aceitar na Conversa' })).toHaveAttribute('href', '/chat');
  });

  it('without an acceptance, there is nothing to withdraw', () => {
    render(<AiConsent terms="t" consented={false} send={vi.fn()} />);
    expect(screen.queryByRole('button', WITHDRAW)).not.toBeInTheDocument();
    expect(screen.getByText(/A IA está desligada/)).toBeInTheDocument();
  });

  it('a failure is said and the acceptance is still shown as given', async () => {
    const user = userEvent.setup();
    render(<AiConsent terms="t" consented send={vi.fn(async () => json(500, {}))} />);
    await user.click(screen.getByRole('button', WITHDRAW));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não deu para retirar o aceite agora.');
    expect(screen.getByRole('button', WITHDRAW)).toBeEnabled();
  });
});
