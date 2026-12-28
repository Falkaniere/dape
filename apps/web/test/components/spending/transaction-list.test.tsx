// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TransactionList } from '@/components/spending/transaction-list';
import { TODAY, itemOf, reais, spendingView } from '../../fixtures/spending-view';

const show = (over: Partial<typeof spendingView> = {}) =>
  render(<TransactionList spending={{ ...spendingView, ...over }} today={TODAY} row={(i) => <li key={i.id}>{i.description}</li>} />);
const rows = () => screen.queryAllByRole('listitem').map((li) => li.textContent);

describe('TransactionList', () => {
  it('groups by day, newest first, with the installments apart', () => {
    show();
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Lançamentos desta fatura');
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Segunda, 11', 'Domingo, 10', 'Sábado, 9', 'Sexta, 8', 'Quarta, 6', 'Segunda, 4', 'Parcelas de compras anteriores',
    ]);
    expect(rows()).toEqual(['others', 'health', 'transport', 'eating-out', 'brother', 'groceries', 'Geladeira', 'Notebook', 'Curso']);
  });
  it('shows the older ones when asked', async () => {
    show({ transactions: Array.from({ length: 10 }, (_, i) => ({ ...itemOf('groceries'), id: `${i}`, description: `t${i}` })) });
    expect(rows()).toHaveLength(8);
    await userEvent.click(screen.getByRole('button', { name: 'Mostrar lançamentos anteriores' }));
    expect(rows()).toHaveLength(10);
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('the search goes through everything, also what is not shown yet', async () => {
    show({ transactions: [...Array.from({ length: 10 }, (_, i) => ({ ...itemOf('groceries'), id: `${i}` })), ...spendingView.transactions] });
    await userEvent.type(screen.getByRole('searchbox', { name: 'Buscar por nome ou categoria' }), 'saúde');
    expect(rows()).toEqual(['health']);
    await userEvent.type(screen.getByRole('searchbox'), 'zzz');
    expect(screen.getByRole('status')).toHaveTextContent('Nada encontrado com “saúdezzz”.');
  });
  it('spending outside the card is apart, with its sum', () => {
    show({ outsideCard: { spending: reais(50), thirdParties: [{ counterpart: 'Bia', amount: reais(300) }], transactions: [{ ...itemOf('groceries'), id: 'pix', description: 'Feira' }] } });
    expect(screen.getByRole('heading', { name: 'Fora do cartão em janeiro' })).toBeInTheDocument();
    expect(screen.getByText(/R\$ 50 em Pix.*Não entra na fatura/)).toBeInTheDocument();
    expect(screen.getByText('De Bia: R$ 300. Não é gasto seu, por isso não está nessa soma.')).toBeInTheDocument();
    expect(rows().at(-1)).toBe('Feira');
  });
  it('without anything, says so instead of offering a search', () => {
    show({ transactions: [], outsideCard: null });
    expect(screen.getByText('Nada lançado ainda.')).toBeInTheDocument();
    expect(screen.queryByRole('searchbox')).toBeNull();
  });
});
