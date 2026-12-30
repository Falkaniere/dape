// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SettleStatement } from '@/components/bills/settle-statement';
import { reply } from '../../fixtures/bills-view';

describe('SettleStatement', () => {
  it('says why it was refused, without calling it settled', async () => {
    const onSettled = vi.fn();
    render(<SettleStatement id="f" onSettled={onSettled} send={(async () => reply(409, { error: { message: 'Essa fatura mudou.' } })) as never} />);
    await userEvent.click(screen.getByRole('button', { name: 'Não falta mais nada nesta fatura' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Essa fatura mudou.');
    expect(onSettled).not.toHaveBeenCalled();
  });
});
