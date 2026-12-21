// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { UnlockPdf } from '@/components/documents/unlock-pdf';

const bytes = new Uint8Array([1, 2, 3]);
afterEach(() => vi.unstubAllGlobals());

describe('UnlockPdf', () => {
  it('the right password returns the unlocked PDF and clears the password from the field', async () => {
    const free = new Uint8Array([9]);
    const unlock = vi.fn(async () => ({ type: 'ok' as const, bytes: free, pages: 1 }));
    const toUnlock = vi.fn();
    const user = userEvent.setup();
    render(<UnlockPdf bytes={bytes} toUnlock={toUnlock} unlock={unlock} />);
    await user.type(screen.getByLabelText('Senha do PDF'), 'my-password');
    await user.click(screen.getByRole('button', { name: 'Desbloquear' }));
    expect(unlock).toHaveBeenCalledWith(bytes, 'my-password');
    expect(toUnlock).toHaveBeenCalledWith(free);
    expect(screen.getByLabelText('Senha do PDF')).toHaveValue('');
  });

  it('the wrong password: "não confere", no request and the password cleared', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const user = userEvent.setup();
    render(<UnlockPdf bytes={bytes} toUnlock={vi.fn()} unlock={async () => ({ type: 'password_wrong' })} />);
    await user.type(screen.getByLabelText('Senha do PDF'), 'wrong');
    await user.click(screen.getByRole('button', { name: 'Desbloquear' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('A senha não confere');
    expect(screen.getByLabelText('Senha do PDF')).toHaveValue('');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('the field is of type password, without autocomplete, and the button only enables with a password', async () => {
    render(<UnlockPdf bytes={bytes} toUnlock={vi.fn()} unlock={vi.fn()} />);
    expect(screen.getByLabelText('Senha do PDF')).toHaveAttribute('type', 'password');
    expect(screen.getByLabelText('Senha do PDF')).toHaveAttribute('autocomplete', 'off');
    expect(screen.getByRole('button', { name: 'Desbloquear' })).toBeDisabled();
  });

  it('an unreadable PDF shows a generic error (without the password)', async () => {
    const user = userEvent.setup();
    render(<UnlockPdf bytes={bytes} toUnlock={vi.fn()} unlock={async () => ({ type: 'error' })} />);
    await user.type(screen.getByLabelText('Senha do PDF'), 'xyz');
    await user.click(screen.getByRole('button', { name: 'Desbloquear' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não consegui abrir esse PDF.');
  });
});
