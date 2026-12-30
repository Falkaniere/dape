// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SignOut } from '@/components/settings/sign-out';

describe('SignOut', () => {
  it('says which account is open, and leaves only after the session is gone', async () => {
    const steps: string[] = [];
    render(<SignOut email="a@b.com" session={{ signOut: async () => void steps.push('session') }} onLeave={() => steps.push('leave')} />);
    expect(screen.getByText('Você entrou com a@b.com.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Sair da conta' }));
    expect(steps).toEqual(['session', 'leave']);
  });
  it('a double click signs out once', async () => {
    const signOut = vi.fn(() => new Promise<void>(() => undefined));
    render(<SignOut session={{ signOut }} onLeave={() => undefined} />);
    await userEvent.dblClick(screen.getByRole('button', { name: 'Sair da conta' }));
    expect(signOut).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Saindo…' })).toBeDisabled();
  });
});
