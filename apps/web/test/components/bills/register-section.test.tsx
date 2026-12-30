// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { RegisterSection } from '@/components/bills/register-section';
import { reply } from '../../fixtures/bills-view';

describe('RegisterSection', () => {
  it('keeps every form folded and leads to income and debts', () => {
    render(<RegisterSection paymentMethods={[]} cards={[]} onChange={() => undefined} send={vi.fn() as never} />);
    expect(screen.getAllByRole('group').every((g) => !g.hasAttribute('open'))).toBe(true);
    expect(screen.getByRole('link', { name: 'Cadastrar renda' })).toHaveAttribute('href', '/first-run?step=incomes&from=accounts');
    expect(screen.getByRole('link', { name: 'Cadastrar dívida' })).toHaveAttribute('href', '/first-run?step=bills&from=accounts');
  });
  it('reloads the screen after saving a bill', async () => {
    const onChange = vi.fn();
    render(<RegisterSection paymentMethods={[]} cards={[]} onChange={onChange} send={vi.fn(async () => reply(201, { id: 'b' })) as never} />);
    await userEvent.click(screen.getByText('Nova conta a pagar', { selector: 'summary' }));
    await userEvent.type(screen.getByLabelText('O que é'), 'Luz');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar conta a pagar' }));
    expect(await screen.findByText('Salvo.')).toBeInTheDocument();
    expect(onChange).toHaveBeenCalledOnce();
  });
});
