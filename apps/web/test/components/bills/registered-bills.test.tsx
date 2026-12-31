// @vitest-environment jsdom
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RegisteredBills } from '@/components/bills/registered-bills';
import { billsView, reply } from '../../fixtures/bills-view';

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
});

describe('RegisteredBills', () => {
  it('lists each bill with what is in force and edits one of them', async () => {
    const onChange = vi.fn();
    render(<RegisteredBills bills={billsView.registered} onChange={onChange} send={vi.fn(async () => reply(200, { id: 'x' })) as never} />);
    await userEvent.click(screen.getByText('Editar contas a pagar'));
    expect(screen.getByText(/2\.600,00 todo dia 5/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Editar Aluguel' }));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Conta alterada.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onChange).toHaveBeenCalledOnce();
  });
  it('without a bill there is nothing to edit', () => {
    expect(render(<RegisteredBills bills={[]} onChange={vi.fn()} send={vi.fn() as never} />).container).toBeEmptyDOMElement();
  });
});
