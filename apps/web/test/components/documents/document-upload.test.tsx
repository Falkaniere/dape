// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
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
  it('uploads the file, reads with the chosen payment method and shows the batch review', async () => {
    const send = router(json(200, { type: 'batch', batchId: 'l1', reconciliation: { type: 'without_total' }, warnings: [], items: [{ proposalId: 'p1', status: 'pending', summary: 'R$ 10,00 · CAFE', effects: [], missing: [], duplicateSuspicions: [], checkedByDefault: true }] }));
    const user = userEvent.setup();
    render(<DocumentSubmission paymentMethods={paymentMethods} send={send} />);
    await user.selectOptions(screen.getByLabelText('De qual conta ou cartão é o documento?'), 'cart');
    await user.upload(screen.getByLabelText('Escolha uma foto ou um PDF'), pdf());
    await user.click(await screen.findByRole('button', { name: 'Ler o documento' }));
    expect(await screen.findByRole('checkbox', { name: /CAFE/ })).toBeChecked();
    const call = send.mock.calls.find((c) => String(c[0]).includes('/process')) as [string, RequestInit];
    expect(call[0]).toBe('/api/documents/d1/process');
    expect(JSON.parse(call[1].body as string)).toEqual({ payment_method_id: 'cart' });
  });

  it('AI failure shows the notice and opens the manual form', async () => {
    const send = router(json(200, { type: 'failure', reason: 'refusal', text: 'Não posso ajudar com esse pedido.' }));
    const user = userEvent.setup();
    render(<DocumentSubmission paymentMethods={paymentMethods} send={send} />);
    await user.upload(screen.getByLabelText('Escolha uma foto ou um PDF'), pdf());
    await user.click(await screen.findByRole('button', { name: 'Ler o documento' }));
    expect(await screen.findByText('Não posso ajudar com esse pedido.')).toBeInTheDocument();
    expect(screen.getByLabelText('O que foi')).toBeInTheDocument();
    expect(JSON.parse((send.mock.calls.find((c) => String(c[0]).includes('/process'))?.[1] as RequestInit).body as string)).toEqual({ payment_method_id: null });
  });
});

const item = (over = {}) => ({ proposalId: 'p1', status: 'pending', summary: 'R$ 10,00 · CAFE', effects: [], missing: [], duplicateSuspicions: [], checkedByDefault: true, ...over });
const withoutMethod = item({ status: 'needs_data', checkedByDefault: false, missing: [{ field: 'paymentMethod', question: 'Foi em qual conta ou cartão?' }] });
const choose = (user: ReturnType<typeof userEvent.setup>) => user.upload(screen.getByLabelText('Escolha uma foto ou um PDF'), pdf());

describe('DocumentSubmission review', () => {
  it('a reading without a payment method asks for it before the review', async () => {
    const send = vi.fn<typeof fetch>(async (url) => {
      if (String(url) === '/api/documents') return json(201, { document_id: 'd1' });
      if (String(url).endsWith('/payment-method')) return json(200, { type: 'batch', batchId: 'l1', items: [item()] });
      return json(200, { type: 'batch', batchId: 'l1', warnings: [], items: [withoutMethod] });
    });
    const user = userEvent.setup();
    render(<DocumentSubmission paymentMethods={paymentMethods} send={send} />);
    await choose(user);
    await user.click(await screen.findByRole('button', { name: 'Ler o documento' }));
    await user.click(await screen.findByRole('button', { name: 'Itaú' }));
    expect(await screen.findByRole('button', { name: 'Anotar 1 lançamento' })).toBeEnabled();
  });

  it('a line the chosen method does not take is shown, without asking again', async () => {
    const send = vi.fn<typeof fetch>(async (url) => {
      if (String(url) === '/api/documents') return json(201, { document_id: 'd1' });
      return json(200, { type: 'batch', batchId: 'l1', warnings: [], items: [withoutMethod] });
    });
    const user = userEvent.setup();
    render(<DocumentSubmission paymentMethods={paymentMethods} send={send} />);
    await choose(user);
    await user.click(await screen.findByRole('button', { name: 'Ler o documento' }));
    await user.click(await screen.findByRole('button', { name: 'Itaú' }));
    expect(await screen.findByText('Falta: Foi em qual conta ou cartão?')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Itaú' })).toBeNull();
  });

  it('a file sent before opens its review again, without reading it', async () => {
    const send = vi.fn<typeof fetch>(async (url) => String(url) === '/api/documents'
      ? json(200, { duplicate: true, document_id: 'd1', batch_id: 'l1', message: 'Este arquivo já foi enviado.' })
      : json(200, { type: 'batch', batchId: 'l1', items: [item()] }));
    const user = userEvent.setup();
    render(<DocumentSubmission paymentMethods={paymentMethods} send={send} />);
    await choose(user);
    expect(await screen.findByText('Você já enviou este arquivo. Estes são os lançamentos que eu li.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Anotar 1 lançamento' })).toBeEnabled();
    expect(send.mock.calls.map((c) => String(c[0]))).toEqual(['/api/documents', '/api/batches/l1/reopen']);
  });

  it('a second file replaces the review of the first', async () => {
    let uploads = 0;
    const send = vi.fn<typeof fetch>(async (url) => String(url) === '/api/documents'
      ? json(201, { document_id: `d${++uploads}` })
      : json(200, { type: 'batch', batchId: 'l1', warnings: [], items: [item()] }));
    const user = userEvent.setup();
    render(<DocumentSubmission paymentMethods={paymentMethods} send={send} />);
    await choose(user);
    await user.click(await screen.findByRole('button', { name: 'Ler o documento' }));
    await screen.findByRole('button', { name: 'Anotar 1 lançamento' });
    await choose(user);
    expect(await screen.findByRole('button', { name: 'Ler o documento' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Anotar 1 lançamento' })).toBeNull();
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
    expect(screen.getByLabelText('Escolha uma foto ou um PDF')).toBeDisabled();
  });

  it('takes no other file while the payment method is being saved', async () => {
    const send = vi.fn<typeof fetch>((url) => {
      if (String(url) === '/api/documents') return Promise.resolve(json(201, { document_id: 'd1' }));
      if (String(url).endsWith('/payment-method')) return new Promise<Response>(() => undefined);
      return Promise.resolve(json(200, { type: 'batch', batchId: 'l1', warnings: [], items: [withoutMethod] }));
    });
    const user = userEvent.setup();
    render(<DocumentSubmission paymentMethods={paymentMethods} send={send} />);
    await choose(user);
    await user.click(await screen.findByRole('button', { name: 'Ler o documento' }));
    await user.click(await screen.findByRole('button', { name: 'Itaú' }));
    expect(screen.getByLabelText('Escolha uma foto ou um PDF')).toBeDisabled();
  });
});
