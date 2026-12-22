// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BillingButton } from '@/components/billing/billing-button';

const reply = (status: number, body: unknown) => vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }));

describe('BillingButton', () => {
  it('posts and goes to the provider page', async () => {
    const send = reply(200, { url: 'https://pay' });
    const go = vi.fn();
    render(<BillingButton path="/api/billing/checkout" body={{ plan: 'plus' }} send={send} go={go}>Assinar o Escada</BillingButton>);
    await userEvent.click(screen.getByRole('button', { name: 'Assinar o Escada' }));
    expect(send.mock.calls[0]?.[0]).toBe('/api/billing/checkout');
    expect(send.mock.calls[0]?.[1]?.body).toBe('{"plan":"plus"}');
    expect(go).toHaveBeenCalledWith('https://pay');
  });

  it('shows the server message and unlocks the button', async () => {
    render(<BillingButton path="/api/billing/portal" send={reply(502, { error: { message: 'Não consegui abrir.' } })}>Gerenciar</BillingButton>);
    await userEvent.click(screen.getByRole('button', { name: 'Gerenciar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não consegui abrir.');
    expect(screen.getByRole('button', { name: 'Gerenciar' })).toBeEnabled();
  });
});
