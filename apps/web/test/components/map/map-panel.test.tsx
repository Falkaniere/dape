// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { cents } from '@dape/core';
import { loadGolden } from './golden';
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => undefined }) }));
import { MapPanel } from '@/components/map/map-panel';

const g1 = loadGolden('01-loan-bank-slip.json');
const g2 = loadGolden('02-card-ipva-revolving.json');
const panel = (g = g1, spending = 5000, send = vi.fn(async () => new Response('{}', { status: 200 }))) =>
  render(<MapPanel snapshot={g.snapshot} today={g.today} initialDailySpending={cents(spending)} initialStrategy="avalanche" send={send as never} />);

describe('MapPanel', () => {
  it('golden 01: the header shows "fevereiro" and the chart has 2+ steps', () => {
    const { container } = panel();
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('em fevereiro');
    expect(container.querySelectorAll('[data-step]').length).toBeGreaterThanOrEqual(2);
  });

  it('the chart flag marks the exit month', () => {
    panel();
    expect(screen.getByText('Fevereiro')).toBeInTheDocument();
  });

  it('shows the next bill, leading to Contas', () => {
    render(<MapPanel snapshot={g1.snapshot} today={g1.today} initialDailySpending={cents(5000)} initialStrategy="avalanche"
      nextBill={{ billId: 'l', description: 'Luz', amount: cents(31000), due: '2027-01-02' as never, day: 2, weekDay: 'sáb', daysLeft: 1 }} />);
    expect(screen.getByRole('link', { name: /Próxima conta: Luz, amanhã/ })).toHaveAttribute('href', '/accounts');
  });

  it('asks what the reported balance already had, beside the table', () => {
    const settlement = {
      balanceDate: g1.today, accountId: 'cc', needsAnswer: true, outdatedBalances: [],
      items: [{ id: 'l', type: 'bill' as const, description: 'Luz', amount: cents(31000), date: g1.today, settledOn: g1.today }],
    };
    render(<MapPanel snapshot={g1.snapshot} today={g1.today} initialDailySpending={cents(5000)} initialStrategy="avalanche" settlement={settlement} />);
    expect(screen.getByRole('checkbox', { name: /Luz, dia 1/ })).toBeInTheDocument();
  });

  it('the month-by-month table has its own title', () => {
    panel();
    expect(screen.getByRole('heading', { level: 3, name: 'Mês a mês' })).toBeInTheDocument();
  });

  it('moving the slider recalculates in the browser and makes NO request', () => {
    const send = vi.fn(async () => new Response('{}'));
    panel(g1, 5000, send);
    fireEvent.change(screen.getByRole('slider'), { target: { value: '300' } });
    expect(screen.getByRole('heading', { level: 2 })).not.toHaveTextContent('em fevereiro');
    expect(send).not.toHaveBeenCalled();
  });

  it('moving the slider changes what goes out in the table', () => {
    panel();
    const february = () => screen.getByRole('row', { name: /fevereiro de 2027/ }).textContent;
    const before = february();
    fireEvent.change(screen.getByRole('slider'), { target: { value: '60' } });
    expect(february()).not.toBe(before);
  });

  it('growing debt: right header and no exit month', () => {
    const g = { ...g2, snapshot: { ...g2.snapshot, incomes: [] } };
    panel(g, 3000);
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Com esse ritmo a dívida cresce');
    expect(screen.queryByText(/Você sai do buraco/)).not.toBeInTheDocument();
  });

  it('date mode: computes the maximum spending from the core and shows it', async () => {
    const user = userEvent.setup();
    panel();
    await user.click(screen.getByLabelText(/Quando quero sair/));
    await user.selectOptions(screen.getByLabelText('Quero sair até'), 'fevereiro de 2027');
    expect(screen.getByText('Gasto por dia: R$ 54,40')).toBeInTheDocument();
  });

  it('impossible target: nothing can be stored and the notice sits with the button', async () => {
    const send = vi.fn(async () => new Response('{}'));
    const user = userEvent.setup();
    panel({ ...g2, snapshot: { ...g2.snapshot, incomes: [] } }, 3000, send);
    await user.click(screen.getByLabelText(/Quando quero sair/));
    const button = screen.getByRole('button', { name: 'Guardar este ritmo' });
    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleDescription(/Nem sem gastar nada dá para sair/);
    await user.click(screen.getByLabelText(/Quanto gasto por dia/));
    expect(button).toBeEnabled();
    expect(send).not.toHaveBeenCalled();
  });

  it('the stored notice goes away when the pace changes', async () => {
    const user = userEvent.setup();
    panel();
    await user.click(screen.getByRole('button', { name: 'Guardar este ritmo' }));
    expect(await screen.findByRole('status')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('slider'), { target: { value: '40' } });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('only the "Guardar este ritmo" button writes (the preferences)', async () => {
    const send = vi.fn(async () => new Response('{}', { status: 200 }));
    const user = userEvent.setup();
    panel(g1, 5000, send);
    await user.click(screen.getByRole('button', { name: 'Guardar este ritmo' }));
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/map/preferences');
    expect(JSON.parse(init.body as string)).toMatchObject({ daily_spending_text: '50', surplus_strategy: 'avalanche' });
    expect(await screen.findByRole('status')).toHaveTextContent('Guardei esse ritmo.');
  });
});
