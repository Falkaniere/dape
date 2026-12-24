// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
const refresh = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
import { AddBill } from '@/components/accounts/add-bill';

describe('AddBill', () => {
  it('opens and closes the bill form', async () => {
    const user = userEvent.setup();
    render(<AddBill />);
    const button = screen.getByRole('button', { name: 'Adicionar' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    await user.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('form', { name: 'Nova conta a pagar' })).toBeInTheDocument();
    await user.click(button);
    expect(screen.queryByRole('form', { name: 'Nova conta a pagar' })).toBeNull();
  });
  it('reloads the screen after saving', async () => {
    const user = userEvent.setup();
    render(<AddBill send={vi.fn(async () => new Response('{"id":"b"}', { status: 201 })) as never} />);
    await user.click(screen.getByRole('button', { name: 'Adicionar' }));
    await user.type(screen.getByLabelText('O que é'), 'Luz');
    await user.click(screen.getByRole('button', { name: 'Salvar conta a pagar' }));
    expect(await screen.findByText('Salvo.')).toBeInTheDocument();
    expect(refresh).toHaveBeenCalledOnce();
  });
});
