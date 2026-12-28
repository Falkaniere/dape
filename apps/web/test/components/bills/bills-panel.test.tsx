// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
const refresh = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { BillsPanel } from '@/components/bills/bills-panel';
import type { Bills } from '@/server/use-cases/bills/get-bills';
import { TODAY, billsView, reply } from '../../fixtures/bills-view';

beforeEach(() => {
  refresh.mockClear();
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute('open', ''); };
});

function show(responses: Response[] = [], bills: Bills = billsView) {
  const send = vi.fn<(url: string) => Promise<Response | undefined>>(async () => responses.shift());
  render(<BillsPanel bills={bills} today={TODAY} paymentMethods={[]} send={send as never} />);
  return send;
}

describe('BillsPanel', () => {
  it('answers what is due and what ends, in this order', () => {
    show();
    expect(screen.getAllByRole('heading').map((h) => h.textContent)).toEqual(expect.arrayContaining(['R$ 430 ainda vencem em janeiro', 'Em junho caem R$ 848 por mês']));
    expect(screen.getByText(/^A pagar em fevereiro/).closest('details')).not.toHaveAttribute('open');
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });
  it('records a payment and undoes it from the message', async () => {
    const send = show([reply(201, { transaction_id: 't' }), reply(200)]);
    await userEvent.click(screen.getAllByRole('button', { name: 'Já paguei Luz' })[0] as HTMLElement);
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Já paguei' }));
    expect(await screen.findByText('Luz: pagamento anotado.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    await userEvent.click(within(screen.getByRole('status')).getByRole('button', { name: 'Desfazer' }));
    expect(await screen.findByText('Luz: pagamento desfeito.')).toBeInTheDocument();
    expect(send.mock.calls[1]?.[0]).toBe('/api/transactions/t/undo');
    expect(refresh).toHaveBeenCalledTimes(2);
  });
  it('undoes a payment of the paid list, and says when it could not', async () => {
    const send = show([reply(500, { error: { message: 'Não deu.' } })]);
    await userEvent.click(screen.getByRole('button', { name: 'Desfazer pagamento de Escola', hidden: true }));
    expect(send.mock.calls[0]?.[0]).toBe('/api/transactions/paid-Escola/undo');
    expect(await screen.findByRole('alert')).toHaveTextContent('Não deu.');
    expect(refresh).not.toHaveBeenCalled();
  });
  it('with nothing left this month, opens the next one', () => {
    show([], { ...billsView, current: { ...billsView.current, unpaid: [] } });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Tudo pago em janeiro');
    expect(screen.getByText(/^A pagar em fevereiro/).closest('details')).toHaveAttribute('open');
  });
  it('what last month left behind stays in sight, with what it means for the projection', () => {
    show([], { ...billsView, previous: { ...billsView.previous, unpaid: billsView.current.unpaid, unpaidTotal: billsView.current.unpaidTotal } });
    expect(screen.getByText('Sem pagamento anotado em dezembro: 2, R$ 430')).toBeInTheDocument();
    expect(screen.getByText(/Não entram mais na projeção/)).toBeInTheDocument();
  });
});
