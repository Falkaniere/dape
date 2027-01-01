// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
const refresh = vi.fn();
const push = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push }) }));
beforeEach(() => push.mockClear());
vi.mock('next/link', () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));
import { DocumentBusyContext } from '@/components/documents/document-busy';
import { DocumentSubmission } from '@/components/documents/document-upload';

const paymentMethods = [{ id: 'cart', name: 'Itaú', type: 'card' as const }];
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const pdf = () => {
  const bytes = new TextEncoder().encode('%PDF-1.4 x');
  const f = new File([bytes], 'f.pdf', { type: 'application/pdf' });
  Object.defineProperty(f, 'arrayBuffer', { value: async () => bytes.buffer });
  return f;
};

function router(process: Response) {
  return vi.fn<typeof fetch>(async (url) => {
    if (String(url) === '/api/documents') return json(201, { document_id: 'd1', source: 'pdf' });
    return process;
  });
}

describe('DocumentSubmission', () => {
  it('leads to sending the last 3 statements at once', () => {
    render(<DocumentSubmission paymentMethods={paymentMethods} send={vi.fn()} />);
    expect(screen.getByRole('link', { name: 'Enviar as 3 últimas faturas' })).toHaveAttribute('href', '/documents/statements');
  });

  it('uploads the file, reads with the chosen payment method and opens the review', async () => {
    const send = router(json(200, { type: 'batch', batchId: 'l1' }));
    const user = userEvent.setup();
    render(<DocumentSubmission paymentMethods={paymentMethods} send={send} />);
    await user.selectOptions(screen.getByLabelText('De qual conta ou cartão é o documento?'), 'cart');
    await user.upload(screen.getByLabelText('Escolha uma foto, um PDF ou uma planilha'), pdf());
    await user.click(await screen.findByRole('button', { name: 'Ler o documento' }));
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith('/documents/l1'));
    const call = send.mock.calls.find((c) => String(c[0]).includes('/process')) as [string, RequestInit];
    expect(call[0]).toBe('/api/documents/d1/process');
    expect(JSON.parse(call[1].body as string)).toEqual({ payment_method_id: 'cart' });
  });

  it('AI failure shows the notice and opens the manual form', async () => {
    const send = router(json(200, { type: 'failure', reason: 'refusal', text: 'Não posso ajudar com esse pedido.' }));
    const user = userEvent.setup();
    render(<DocumentSubmission paymentMethods={paymentMethods} send={send} />);
    await user.upload(screen.getByLabelText('Escolha uma foto, um PDF ou uma planilha'), pdf());
    await user.click(await screen.findByRole('button', { name: 'Ler o documento' }));
    expect(await screen.findByText('Não posso ajudar com esse pedido.')).toBeInTheDocument();
    expect(screen.getByLabelText('O que foi')).toBeInTheDocument();
    expect(JSON.parse((send.mock.calls.find((c) => String(c[0]).includes('/process'))?.[1] as RequestInit).body as string)).toEqual({ payment_method_id: null });
  });
});

const choose = (user: ReturnType<typeof userEvent.setup>) => user.upload(screen.getByLabelText('Escolha uma foto, um PDF ou uma planilha'), pdf());

describe('DocumentSubmission review', () => {
  it('a file sent before opens its review again, without reading it', async () => {
    const send = vi.fn<typeof fetch>(async (url) => String(url) === '/api/documents'
      ? json(200, { duplicate: true, document_id: 'd1', batch_id: 'l1', message: 'Este arquivo já foi enviado.' })
      : json(200, { type: 'batch', batchId: 'l1', items: [] }));
    render(<DocumentSubmission paymentMethods={paymentMethods} send={send} />);
    await choose(userEvent.setup());
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith('/documents/l1'));
    expect(send.mock.calls.map((c) => String(c[0]))).toEqual(['/api/documents', '/api/batches/l1/reopen']);
  });

  it('a spreadsheet needs the account or card first: it can be chosen and read again, without the manual form', async () => {
    const send = router(json(200, { type: 'failure', reason: 'choose_method', text: 'x' }));
    const user = userEvent.setup();
    render(<DocumentSubmission paymentMethods={paymentMethods} send={send} />);
    await choose(user);
    await user.click(await screen.findByRole('button', { name: 'Ler o documento' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Para ler uma planilha, responda antes: “De qual conta ou cartão é o documento?”');
    expect(screen.queryByLabelText('O que foi')).toBeNull();
    expect(screen.getByRole('button', { name: 'Ler o documento' })).toBeEnabled();
  });

  it('a card spreadsheet asks which month it is due and reads again with it', async () => {
    const read = vi.fn<typeof fetch>(router(json(200, { type: 'failure', reason: 'choose_month', text: 'Preciso saber em que mês a fatura vence.', months: ['2027-02', '2027-01'] })));
    const user = userEvent.setup();
    render(<DocumentSubmission paymentMethods={paymentMethods} send={read} />);
    await choose(user);
    await user.click(await screen.findByRole('button', { name: 'Ler o documento' }));
    const month = await screen.findByLabelText('Em que mês essa fatura vence?');
    expect(screen.getByRole('button', { name: 'Ler o documento' })).toBeDisabled();
    await user.selectOptions(month, 'Janeiro de 2027');
    await user.click(screen.getByRole('button', { name: 'Ler o documento' }));
    expect(JSON.parse(read.mock.calls.at(-1)![1]!.body as string)).toMatchObject({ statement_month: '2027-01' });
    await user.selectOptions(screen.getByLabelText('De qual conta ou cartão é o documento?'), '');
    expect(screen.queryByLabelText('Em que mês essa fatura vence?')).toBeNull();
  });

  it('tells the chat it is busy while sending and reading, and frees it after a failure', async () => {
    const report = vi.fn();
    const answers: ((r: Response) => void)[] = [];
    const send = vi.fn<typeof fetch>(() => new Promise<Response>((resolve) => answers.push(resolve)));
    const user = userEvent.setup();
    render(<DocumentBusyContext value={report}><DocumentSubmission paymentMethods={paymentMethods} send={send} /></DocumentBusyContext>);
    await choose(user);
    await vi.waitFor(() => expect(report).toHaveBeenLastCalledWith(true));
    answers[0]?.(json(201, { document_id: 'd1' }));
    await screen.findByRole('button', { name: 'Ler o documento' });
    await vi.waitFor(() => expect(report).toHaveBeenLastCalledWith(false));
    await user.click(screen.getByRole('button', { name: 'Ler o documento' }));
    expect(report).toHaveBeenLastCalledWith(true);
    answers[1]?.(json(200, { type: 'failure', reason: 'timeout', text: 'A resposta demorou demais.' }));
    await screen.findByText('A resposta demorou demais.');
    await vi.waitFor(() => expect(report).toHaveBeenLastCalledWith(false));
  });

  it('takes no other file while one is being read, so a late answer cannot replace it', async () => {
    const send = vi.fn<typeof fetch>((url) => String(url) === '/api/documents'
      ? Promise.resolve(json(201, { document_id: 'd1' }))
      : new Promise<Response>(() => undefined));
    const user = userEvent.setup();
    render(<DocumentSubmission paymentMethods={paymentMethods} send={send} />);
    await choose(user);
    await user.click(await screen.findByRole('button', { name: 'Ler o documento' }));
    expect(screen.getByLabelText('Escolha uma foto, um PDF ou uma planilha')).toBeDisabled();
  });
});
