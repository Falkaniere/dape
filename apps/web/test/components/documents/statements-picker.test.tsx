// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReadStatementOptions, StatementRead } from '@/client/statements/read-statement';
import { reviewBatch } from '../../fixtures/review-batch';

const readStatement = vi.hoisted(() => vi.fn<(file: File, o: ReadStatementOptions) => Promise<StatementRead>>());
vi.mock('@/client/statements/read-statement', () => ({ readStatement }));
import { StatementsPicker } from '@/components/documents/statements-picker';

const read = (batchId: string, statementMonth: string): StatementRead => ({ type: 'read', statement: { ...reviewBatch({ batchId }), statementMonth: statementMonth as never } });
const files = (...names: string[]) => names.map((n) => new File(['x'], n));
const input = () => screen.getByLabelText('Escolha até 3 faturas do mesmo cartão');
const choose = (...names: string[]) => fireEvent.change(input(), { target: { files: files(...names) } });

function show() {
  const onRead = vi.fn();
  render(<StatementsPicker onRead={onRead} send={vi.fn()} />);
  return onRead;
}
beforeEach(() => { readStatement.mockReset(); });

describe('StatementsPicker', () => {
  it('reads one at a time, and one that fails does not lose the others', async () => {
    let free: (r: StatementRead) => void = () => undefined;
    readStatement.mockResolvedValueOnce(read('b1', '2026-12')).mockImplementationOnce(() => new Promise((r) => { free = r; })).mockRejectedValueOnce(new Error('x'));
    const onRead = show();
    choose('a.pdf', 'b.pdf', 'c.pdf');
    expect(await screen.findByText('Lendo 2 de 3…')).toBeInTheDocument();
    expect(input()).toBeDisabled();
    expect(readStatement).toHaveBeenCalledTimes(2);
    free({ type: 'recorded', batchId: 'b2' });
    await vi.waitFor(() => expect(onRead).toHaveBeenCalledOnce());
    expect(onRead.mock.calls[0]?.[0]).toMatchObject({ statements: [{ batchId: 'b1' }], recorded: ['b2'], notices: ['c.pdf: não deu para ler agora.'] });
  });

  it('keeps one statement of each month', async () => {
    readStatement.mockResolvedValueOnce(read('b1', '2026-12')).mockResolvedValueOnce(read('b2', '2026-12'));
    const onRead = show();
    choose('a.pdf', 'b.pdf');
    await vi.waitFor(() => expect(onRead).toHaveBeenCalledOnce());
    expect(onRead.mock.calls[0]?.[0]).toMatchObject({ statements: [{ batchId: 'b1' }], notices: [expect.stringContaining('b.pdf: vence no mesmo mês')] });
  });

  it('says why when none could be read, and takes files again', async () => {
    readStatement.mockResolvedValue({ type: 'left_out', reason: 'não parece uma fatura de cartão.' });
    const onRead = show();
    choose('a.pdf');
    expect(await screen.findByText('a.pdf: não parece uma fatura de cartão.')).toBeInTheDocument();
    expect(onRead).not.toHaveBeenCalled();
    expect(input()).toBeEnabled();
  });

  it('more than 3 files are not read', () => {
    show();
    choose('a', 'b', 'c', 'd');
    expect(screen.getByRole('alert')).toHaveTextContent('Escolha até 3 arquivos');
    expect(readStatement).not.toHaveBeenCalled();
  });

  it('a protected file can be left out', async () => {
    readStatement.mockImplementation(async (file, { unlock }) => {
      const bytes = await unlock({ name: file.name, bytes: new Uint8Array() });
      return { type: 'left_out', reason: bytes === null ? 'tem senha.' : 'aberta.' };
    });
    show();
    choose('a.pdf');
    expect(await screen.findByLabelText('Senha do PDF')).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Deixar esta de fora' }));
    expect(await screen.findByText('a.pdf: tem senha.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Senha do PDF')).toBeNull();
  });
});
