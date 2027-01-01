import { describe, expect, it, vi } from 'vitest';
import { readStatement } from '@/client/statements/read-statement';
import { reviewBatch } from '../../fixtures/review-batch';

const CARD = { name: 'Banco', closingDay: 3, dueDay: 10 };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const file = (text = '%PDF-1.4') => new File([text], 'dez.pdf');
const process = (body: unknown) => ({ '/api/documents': json(201, { document_id: 'd1' }), '/api/documents/d1/process': json(200, body) });

function read(replies: Record<string, Response>, { password = false, unlocked = null as Uint8Array | null } = {}) {
  const send = vi.fn<typeof fetch>(async (url) => replies[String(url)] ?? json(500, {}));
  const unlock = vi.fn(async () => unlocked);
  return { send, unlock, result: readStatement(file(), { send, needsPassword: async () => password, unlock }) };
}

describe('readStatement', () => {
  it('sends the file and reads it without saying the card', async () => {
    const { send, result } = read(process({ type: 'batch', ...reviewBatch(), card: CARD }));
    expect(await result).toMatchObject({ type: 'read', statement: { batchId: 'l1', statementMonth: '2026-12', card: CARD } });
    expect(JSON.parse((send.mock.calls[1]?.[1] as RequestInit).body as string)).toEqual({ payment_method_id: null });
  });

  it.each([
    ['another document', { type: 'batch', ...reviewBatch({ statementMonth: null }), card: null }, 'não parece uma fatura de cartão.'],
    ['an unreadable due date', { type: 'batch', ...reviewBatch({ statementMonth: null }), card: CARD }, 'não consegui ler quando ela vence.'],
    ['no purchases', { type: 'batch', ...reviewBatch({ items: [], statementMonth: null }), card: CARD }, 'não achei compras nela.'],
    ['a failed reading', { type: 'failure', text: 'A leitura demorou demais.' }, 'A leitura demorou demais.'],
  ])('leaves out %s, saying why', async (_name, body, reason) => {
    expect(await read(process(body)).result).toEqual({ type: 'left_out', reason });
  });

  it('leaves out what the server refuses', async () => {
    expect(await read({ '/api/documents': json(413, { error: { message: 'Arquivo grande demais.' } }) }).result).toEqual({ type: 'left_out', reason: 'Arquivo grande demais.' });
    expect(await read({ '/api/documents': json(201, { document_id: 'd1' }) }).result).toEqual({ type: 'left_out', reason: 'não deu para ler agora.' });
  });

  it('a file sent before opens again, without another reading', async () => {
    const sent = json(200, { duplicate: true, batch_id: 'l1' });
    const { send, result } = read({ '/api/documents': sent, '/api/batches/l1/reopen': json(200, { type: 'batch', ...reviewBatch() }) });
    expect(await result).toMatchObject({ type: 'read', statement: { batchId: 'l1' } });
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('one already reviewed counts as recorded', async () => {
    const replies = { '/api/documents': json(200, { duplicate: true, batch_id: 'l1' }), '/api/batches/l1/reopen': json(200, { type: 'batch', ...reviewBatch({ items: [], statementMonth: null }) }) };
    expect(await read(replies).result).toEqual({ type: 'recorded', batchId: 'l1' });
  });

  it('a duplicate that was never read says so', async () => {
    expect(await read({ '/api/documents': json(200, { duplicate: true, batch_id: null, message: 'Este arquivo já foi enviado.' }) }).result).toEqual({ type: 'left_out', reason: 'Este arquivo já foi enviado.' });
  });

  it('a protected PDF is sent unlocked, or left out without being sent', async () => {
    const ok = read(process({ type: 'batch', ...reviewBatch(), card: CARD }), { password: true, unlocked: new TextEncoder().encode('free') });
    expect(await ok.result).toMatchObject({ type: 'read' });
    expect(await ((ok.send.mock.calls[0]?.[1] as RequestInit).body as FormData).get('file')).toHaveProperty('size', 4);
    const gaveUp = read({}, { password: true });
    expect(await gaveUp.result).toMatchObject({ type: 'left_out' });
    expect(gaveUp.send).not.toHaveBeenCalled();
  });
});
