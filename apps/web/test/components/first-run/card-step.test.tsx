// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { CardStep } from '@/components/first-run/card-step';
import { fakeSend } from './support';

const accounts = [{ id: 'a', name: 'Conta', balance: null, inCash: true }];

describe('CardStep', () => {
  it('offers the last statement, the form and the way out for who uses no card', async () => {
    const { send, calls } = fakeSend({ status: 200, body: { ok: true } });
    const onNext = vi.fn();
    render(<CardStep accounts={accounts} hasCard={false} onNext={onNext} onChange={() => undefined} send={send} />);
    expect(screen.getByRole('link', { name: /Enviar a última fatura/ })).toHaveAttribute('href', '/first-run/statement');
    await userEvent.click(screen.getByRole('button', { name: 'Não uso cartão de crédito' }));
    expect(calls()[0]?.url).toBe('/api/first-run/no-card');
    expect(onNext).toHaveBeenCalledOnce();
  });
  it('a choice that was not kept is said, and does not go on', async () => {
    const { send } = fakeSend({ status: 500, body: {} });
    const onNext = vi.fn();
    render(<CardStep accounts={accounts} hasCard={false} onNext={onNext} onChange={() => undefined} send={send} />);
    await userEvent.click(screen.getByRole('button', { name: 'Não uso cartão de crédito' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não deu para salvar agora');
    expect(onNext).not.toHaveBeenCalled();
  });
  it('saving the card reloads and goes on', async () => {
    const { send } = fakeSend();
    const onNext = vi.fn();
    const onChange = vi.fn();
    render(<CardStep accounts={accounts} hasCard={false} onNext={onNext} onChange={onChange} send={send} />);
    await userEvent.type(screen.getByLabelText('Fecha no dia'), '25');
    await userEvent.type(screen.getByLabelText('Vence no dia'), '5');
    await userEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(onChange).toHaveBeenCalledOnce();
    expect(onNext).toHaveBeenCalledOnce();
  });
  it('with a card saved, another one is optional and saving it stays in the step', async () => {
    const { send } = fakeSend();
    const onNext = vi.fn();
    const onChange = vi.fn();
    render(<CardStep accounts={accounts} hasCard onNext={onNext} onChange={onChange} send={send} />);
    expect(screen.queryByRole('button', { name: 'Não uso cartão de crédito' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByText('Adicionar outro cartão'));
    await userEvent.type(screen.getByLabelText('Nome do cartão'), 'Inter');
    await userEvent.type(screen.getByLabelText('Fecha no dia'), '10');
    await userEvent.type(screen.getByLabelText('Vence no dia'), '17');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar cartão' }));
    expect(onChange).toHaveBeenCalledOnce();
    expect(onNext).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Fecha no dia')).toHaveValue(null);
  });
});
