// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('next/link', () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));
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

describe('DocumentSubmission with several-files import', () => {
  it('appears only when the plan has it', () => {
    const { rerender } = render(<DocumentSubmission paymentMethods={paymentMethods} />);
    expect(screen.queryByLabelText('Até 6 arquivos de uma vez')).toBeNull();
    rerender(<DocumentSubmission paymentMethods={paymentMethods} multiMonthSlots={6} />);
    expect(screen.getByLabelText('Até 6 arquivos de uma vez')).toBeInTheDocument();
  });
});
