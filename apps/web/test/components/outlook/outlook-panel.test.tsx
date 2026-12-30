// @vitest-environment jsdom
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));

import { OutlookPanel } from '@/components/outlook/outlook-panel';
import type { Outlook } from '@/server/use-cases/get-outlook';
import { noMarks, outlookView as view } from '../../fixtures/outlook-view';

const scrolled = vi.fn();
beforeAll(() => { Element.prototype.scrollIntoView = scrolled; });
/** Both layouts are in the page and the width shows one: these tests read one at a time. */
const layout = (name: 'phone' | 'wide' | 'wide-detail') => within(document.querySelector<HTMLElement>(`[data-layout=${name}]`)!);
const show = (outlook: Outlook) => render(<OutlookPanel outlook={outlook} settlement={null} send={vi.fn() as never} />);

describe('OutlookPanel', () => {
  it('opens on the lowest month, with the answer in the title', () => {
    show(view);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('O dinheiro acaba em fevereiro e volta ao azul em julho');
    expect(layout('phone').getByText('Abril, fundo do poço')).toBeInTheDocument();
    expect(layout('wide-detail').getByRole('heading', { level: 2 })).toHaveTextContent('Abril: saem R$ 8.620');
    expect(layout('phone').getByText('Mês escolhido')).toBeInTheDocument();
    expect(layout('phone').getByRole('region', { name: 'O que sai em abril' })).toBeInTheDocument();
    expect(layout('phone').getByText('Se não passar do teto nesta fatura: volta ao azul em junho')).toBeInTheDocument();
    expect(screen.getByText('A reserva de R$ 3.000 não entra nesta projeção.')).toBeInTheDocument();
  });
  it('the arrows and the table move the same month', async () => {
    show(view);
    await userEvent.click(screen.getByRole('button', { name: 'Próximo mês' }));
    expect(layout('wide-detail').getByRole('heading', { level: 2 })).toHaveTextContent('Maio: saem R$ 8.308');
    await userEvent.click(layout('phone').getByRole('button', { name: /^Dezembro/ }));
    expect(layout('wide-detail').getByRole('heading', { level: 2 })).toHaveTextContent('Dezembro: saem R$ 9.300');
    expect(layout('phone').getByText('Dezembro', { selector: 'span' })).toBeInTheDocument();
    expect(scrolled).toHaveBeenCalled();
  });
  it('on a computer, the scenario is beside the basis and the table has the months as columns', async () => {
    show(view);
    const basis = screen.getByText(/^Saldo na conta no fim de cada mês/);
    expect(within(basis.parentElement as HTMLElement).getByText('Se não passar do teto nesta fatura: volta ao azul em junho')).toBeInTheDocument();
    await userEvent.click(layout('wide').getByRole('button', { name: /^Dezembro/ }));
    expect(layout('wide-detail').getByRole('heading', { level: 2 })).toHaveTextContent('Dezembro: saem R$ 9.300');
  });
  it('a chosen month that is no longer in the list gives way to the lowest', async () => {
    const { rerender } = show(view);
    await userEvent.click(layout('phone').getByRole('button', { name: /^Janeiro/ }));
    const next = { ...view, steps: view.steps.slice(1) };
    rerender(<OutlookPanel outlook={next} settlement={null} send={vi.fn() as never} />);
    expect(layout('wide-detail').getByRole('heading', { level: 2 })).toHaveTextContent('Abril: saem');
  });
  it('without a hole it opens on the current month', () => {
    show({ ...view, marks: noMarks, atCeiling: null, reserve: null });
    expect(layout('wide-detail').getByRole('heading', { level: 2 })).toHaveTextContent('Janeiro: saem');
    expect(screen.queryByText(/Se não passar do teto|reserva/)).toBeNull();
  });
  it('without history it does not call it the current pace, and says what is missing', () => {
    show({ ...view, estimate: { hasPace: false, cardsWithoutPace: ['Visa'], cardsOutsideBalance: [] } });
    expect(screen.getByText(/Faltam aqui os gastos do dia a dia/)).toBeInTheDocument();
    expect(screen.queryByText('Se continuar assim')).toBeNull();
  });
  it('without enough data shows no number, only what is missing', () => {
    show({ type: 'incomplete', missing: ['income', 'balance'], questions: ['Qual é a taxa da dívida?'] });
    expect(screen.getAllByRole('listitem').map((l) => l.textContent)).toEqual(['Quanto você recebe e em que dia', 'O saldo de hoje das suas contas', 'Qual é a taxa da dívida?']);
    expect(screen.getByRole('link', { name: 'Completar meus dados' })).toHaveAttribute('href', '/first-run');
    expect(screen.queryByRole('table')).toBeNull();
  });
});
