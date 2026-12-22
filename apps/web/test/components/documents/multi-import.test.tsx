// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MultiImport } from '@/components/documents/multi-import';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const file = (name: string) => {
  const bytes = new TextEncoder().encode('%PDF-1.4 x');
  const f = new File([bytes], name, { type: 'application/pdf' });
  Object.defineProperty(f, 'arrayBuffer', { value: async () => bytes.buffer });
  return f;
};
const batch = { type: 'batch', batchId: 'l1', warnings: [], items: [{ proposalId: 'p1', status: 'pending', summary: 'CAFE', effects: [], missing: [], duplicateSuspicions: [], checkedByDefault: true }] };
const server = (upload: () => Response = () => json(201, { document_id: 'd1' })) => vi.fn<typeof fetch>(async (url) => {
  if (String(url) === '/api/documents') return upload();
  if (String(url).includes('/process')) return json(200, batch);
  return json(200, { confirmed: 1, discarded: 0 });
});
const uploads = (send: ReturnType<typeof server>) => send.mock.calls.filter((c) => c[0] === '/api/documents').length;

function setup(send = server(), slots = 6, needsPassword = async () => false) {
  render(<MultiImport slots={slots} paymentMethodId={null} send={send} needsPassword={needsPassword} />);
  return { send, user: userEvent.setup(), input: screen.getByLabelText('Até 6 arquivos de uma vez') };
}

describe('MultiImport', () => {
  it('reads one file at a time: the next one waits for the review', async () => {
    const m = setup();
    await m.user.upload(m.input, [file('jan.pdf'), file('fev.pdf')]);
    expect(await screen.findByRole('checkbox', { name: /CAFE/ })).toBeChecked();
    expect(screen.getByText('Arquivo 1 de 2: jan.pdf')).toBeVisible();
    expect(uploads(m.send)).toBe(1);
    await m.user.click(screen.getByRole('button', { name: 'Ler o próximo arquivo' }));
    expect(await screen.findByText('Arquivo 2 de 2: fev.pdf')).toBeVisible();
    expect(uploads(m.send)).toBe(2);
    expect(screen.queryByRole('button', { name: 'Ler o próximo arquivo' })).toBeNull();
  });

  it.each([
    [7, 20, 'Escolha até 6 arquivos.'],
    [3, 2, 'Seu plano tem 2 documentos disponíveis neste mês. Escolha até essa quantidade.'],
  ])('%i files with %i slots are refused before any upload', async (count, slots, text) => {
    const m = setup(server(), slots);
    await m.user.upload(m.input, Array.from({ length: count }, (_, i) => file(`${i}.pdf`)));
    expect(await screen.findByRole('alert')).toHaveTextContent(text);
    expect(uploads(m.send)).toBe(0);
  });

  it('a file that cannot be read shows why and lets the person go on', async () => {
    const m = setup(server(() => json(422, { error: { message: 'Esse tipo de arquivo não é aceito.' } })));
    await m.user.upload(m.input, [file('a.pdf'), file('b.pdf')]);
    expect(await screen.findByRole('alert')).toHaveTextContent('não é aceito');
    expect(screen.getByRole('button', { name: 'Ler o próximo arquivo' })).toBeVisible();
  });

  it('a PDF with a password is left for the single upload', async () => {
    const m = setup(server(), 6, async () => true);
    await m.user.upload(m.input, [file('a.pdf')]);
    expect(await screen.findByRole('alert')).toHaveTextContent('tem senha');
    expect(uploads(m.send)).toBe(0);
  });
});
