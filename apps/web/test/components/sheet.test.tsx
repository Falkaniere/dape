// @vitest-environment jsdom
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Sheet } from '@/components/sheet';

beforeAll(() => {
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.open = false; this.dispatchEvent(new Event('close')); };
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.open = true; };
});

describe('Sheet', () => {
  it('opens as a named dialog and closes with the button', async () => {
    const onDismiss = vi.fn();
    render(<Sheet label="Novo gasto" onDismiss={onDismiss}><p>conteúdo</p></Sheet>);
    expect(screen.getByRole('dialog', { name: 'Novo gasto' })).toHaveTextContent('conteúdo');
    await userEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
  it('gives the focus back to what opened it, also when it leaves without being closed', () => {
    render(<button type="button">abrir</button>);
    screen.getByRole('button', { name: 'abrir' }).focus();
    const sheet = render(<Sheet label="Novo gasto" onDismiss={vi.fn()}><p>conteúdo</p></Sheet>);
    screen.getByRole('button', { name: 'Fechar' }).focus();
    sheet.unmount();
    expect(screen.getByRole('button', { name: 'abrir' })).toHaveFocus();
  });
  it('leaves the closing to its content when that has its own button', () => {
    render(<Sheet label="Novo gasto" onDismiss={vi.fn()} closeInContent><p>conteúdo</p></Sheet>);
    expect(screen.queryByRole('button', { name: 'Fechar' })).toBeNull();
  });
});
