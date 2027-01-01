// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { StatementsPayment } from '@/components/documents/statements-payment';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const statements = [
  { batchId: 'b1', referenceMonth: '2026-11', dueAt: '2026-11-05', amount: 330750 },
  { batchId: 'b2', referenceMonth: '2026-12', dueAt: '2026-12-07', amount: 100000 },
];

function show(answers: (url: string, n: number) => Response) {
  let n = 0;
  const send = vi.fn<typeof fetch>(async (url) => answers(String(url), ++n));
  const onDone = vi.fn();
  render(<StatementsPayment batchIds={['b1', 'b2']} onDone={onDone} send={send} />);
  return { send, onDone, user: userEvent.setup(), paid: () => send.mock.calls.filter((c) => String(c[0]).endsWith('/paid')) };
}

describe('StatementsPayment', () => {
  it('starts with nothing checked and records only the ones the user says, on the due date', async () => {
    const { user, onDone, paid } = show((url) => json(200, url.includes('payments') ? { statements } : { type: 'paid' }));
    const nov = await screen.findByRole('checkbox', { name: /Novembro/ });
    for (const box of screen.getAllByRole('checkbox')) expect(box).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Nenhuma foi paga ainda' })).toBeInTheDocument();
    await user.click(nov);
    await user.click(screen.getByRole('button', { name: 'Já paguei esta' }));
    await vi.waitFor(() => expect(onDone).toHaveBeenCalledOnce());
    expect(paid().map((c) => [c[0], JSON.parse((c[1] as RequestInit).body as string)])).toEqual([['/api/batches/b1/paid', { on_due_date: true }]]);
  });

  it('none paid goes on without recording', async () => {
    const { user, onDone, paid } = show(() => json(200, { statements }));
    await user.click(await screen.findByRole('button', { name: 'Nenhuma foi paga ainda' }));
    expect(onDone).toHaveBeenCalledOnce();
    expect(paid()).toEqual([]);
  });

  it('with nothing to ask it goes on by itself', async () => {
    const { onDone } = show(() => json(200, { statements: [] }));
    await vi.waitFor(() => expect(onDone).toHaveBeenCalledOnce());
  });

  it('a failure keeps what was not recorded, and the recorded one is not sent again', async () => {
    const { user, onDone, paid } = show((url, n) => (url.includes('payments') ? json(200, { statements }) : n === 3 ? json(500, {}) : json(200, { type: 'paid' })));
    for (const box of await screen.findAllByRole('checkbox')) await user.click(box);
    await user.click(screen.getByRole('button', { name: 'Já paguei estas 2' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não deu para anotar');
    expect(onDone).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Já paguei esta' }));
    await vi.waitFor(() => expect(onDone).toHaveBeenCalledOnce());
    expect(paid().map((c) => c[0])).toEqual(['/api/batches/b1/paid', '/api/batches/b2/paid', '/api/batches/b2/paid']);
  });

  it('a question that did not load can be tried again', async () => {
    const { user } = show((_url, n) => (n === 1 ? json(500, {}) : json(200, { statements })));
    await user.click(await screen.findByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findAllByRole('checkbox')).toHaveLength(2);
  });
});
