import { describe, expect, it } from 'vitest';
import { handleBatchDecision, handleBatchReopening, handlePaymentMethodAssignment, handleProcessing, handleStatementPaid, handleStatementsToConfirm } from '@/server/use-cases/documents/documents-handler';
import type { DocumentsHandlerDependencies } from '@/server/use-cases/documents/documents-handler';

const UUID = 'd1111111-1111-4111-8111-111111111111';
const cred = { authorization: 'Bearer jwt', cookies: {} };

function build(authenticated = true) {
  const dep = {
    verifier: { verify: async () => { if (!authenticated) throw new Error('x'); return { sub: 'a1111111-1111-4111-8111-111111111111', role: 'authenticated' as const }; } },
    processing: {
      executor: { withUserDbTransaction: async (_c: unknown, fn: (tx: never) => Promise<unknown>) => fn({} as never) },
      documents: { get: async () => null },
    },
    decision: {
      executor: { withUserDbTransaction: async (_c: unknown, fn: (tx: never) => Promise<unknown>) => fn({} as never) },
      batches: { batchProposals: async () => null },
    },
    reopening: {
      executor: { withUserDbTransaction: async (_c: unknown, fn: (tx: never) => Promise<unknown>) => fn({} as never) },
      batches: { reopen: async () => false },
    },
    statement: {
      executor: { withUserDbTransaction: async (_c: unknown, fn: (tx: never) => Promise<unknown>) => fn({} as never) },
      batches: { batchProposals: async () => null },
      snapshot: { load: async () => ({ snapshot: { accounts: [], cards: [] }, dataVersion: 1 }) },
    },
  } as unknown as DocumentsHandlerDependencies;
  return dep;
}

describe('handleProcessing', () => {
  it('without a session → 401; id that is not a UUID → 404; invalid payment_method_id → 422', async () => {
    expect((await handleProcessing(build(false), { documentId: UUID, body: {}, credentials: cred })).status).toBe(401);
    expect((await handleProcessing(build(), { documentId: 'abc', body: { payment_method_id: null }, credentials: cred })).status).toBe(404);
    expect((await handleProcessing(build(), { documentId: UUID, body: { payment_method_id: 3 }, credentials: cred })).status).toBe(422);
  });

  it('nonexistent document or another user\'s → same 404', async () => {
    expect((await handleProcessing(build(), { documentId: UUID, body: { payment_method_id: null }, credentials: cred })).status).toBe(404);
  });
});

describe('handleBatchDecision', () => {
  it('without a session → 401; invalid id or nonexistent batch → 404; invalid mode, extra field or non-UUID ids → 422', async () => {
    expect((await handleBatchDecision(build(false), { batchId: UUID, body: { mode: 'all' }, credentials: cred })).status).toBe(401);
    expect((await handleBatchDecision(build(), { batchId: 'x', body: { mode: 'all' }, credentials: cred })).status).toBe(404);
    expect((await handleBatchDecision(build(), { batchId: UUID, body: { mode: 'all' }, credentials: cred })).status).toBe(404);
    for (const body of [{ mode: 'delete' }, { mode: 'all', extra: 1 }, { mode: 'selected', ids: ['nao-uuid'] }, null]) {
      expect((await handleBatchDecision(build(), { batchId: UUID, body, credentials: cred })).status, JSON.stringify(body)).toBe(422);
    }
  });
});

describe('statement routes', () => {
  it('card assignment: 401, 404, 422 and unknown batch', async () => {
    const body = { payment_method_id: UUID };
    expect((await handlePaymentMethodAssignment(build(false), { batchId: UUID, body, credentials: cred })).status).toBe(401);
    expect((await handlePaymentMethodAssignment(build(), { batchId: 'x', body, credentials: cred })).status).toBe(404);
    expect((await handlePaymentMethodAssignment(build(), { batchId: UUID, body: { payment_method_id: 'x' }, credentials: cred })).status).toBe(422);
    expect((await handlePaymentMethodAssignment(build(), { batchId: UUID, body, credentials: cred })).status).toBe(404);
  });

  it('paid statement: 401 and unknown batch', async () => {
    expect((await handleStatementPaid(build(false), { batchId: UUID, body: null, credentials: cred })).status).toBe(401);
    expect((await handleStatementPaid(build(), { batchId: UUID, body: null, credentials: cred })).status).toBe(404);
    expect((await handleStatementPaid(build(), { batchId: UUID, body: { pay_on: 'amanhã' }, credentials: cred })).status).toBe(422);
  });
});

describe('handleStatementsToConfirm', () => {
  it('401, 422 without readable ids, and nothing to ask about unknown batches', async () => {
    expect((await handleStatementsToConfirm(build(false), { ids: [UUID], credentials: cred })).status).toBe(401);
    expect((await handleStatementsToConfirm(build(), { ids: [], credentials: cred })).status).toBe(422);
    expect((await handleStatementsToConfirm(build(), { ids: ['x'], credentials: cred })).status).toBe(422);
  });
});

describe('handleBatchReopening', () => {
  it('without a session → 401; invalid id or a batch that cannot be reopened → 404', async () => {
    expect((await handleBatchReopening(build(false), { batchId: UUID, credentials: cred })).status).toBe(401);
    expect((await handleBatchReopening(build(), { batchId: 'x', credentials: cred })).status).toBe(404);
    expect((await handleBatchReopening(build(), { batchId: UUID, credentials: cred })).status).toBe(404);
  });

  it('a decision stopped by new duplicates is a 409 with the lines to review again', async () => {
    const dep = build();
    const data = { type: 'expense', totalAmount: 5000, amount: 5000, date: '2027-01-04', description: 'Mercado', paymentMethodId: 'acc', paymentMethodType: 'account', installments: 1, documentInstallment: null, source: 'pdf' };
    const manual = { id: 't1', accountId: 'acc', cardId: null, totalAmount: 5000, date: '2027-01-04', description: 'Mercado', source: 'manual', externalId: null };
    Object.assign(dep.decision, {
      batches: { batchProposals: async () => [{ id: UUID, status: 'pending', missingFields: [], hasDuplicateSuspicion: false, data }], updateProposal: async () => undefined },
      confirmation: { snapshot: { load: async () => ({ snapshot: { transactions: [manual], installments: [] }, dataVersion: 1 }) } },
    });
    const r = await handleBatchDecision(dep, { batchId: UUID, body: { mode: 'selected', ids: [UUID] }, credentials: cred });
    expect(r).toMatchObject({ status: 409, body: { error: { field: 'duplicates' }, items: [{ proposalId: UUID, checkedByDefault: false }] } });
    const lost = { mode: 'selected', ids: [UUID], acknowledged_duplicates: [] };
    Object.assign(dep.decision.batches, { batchProposals: async () => [{ id: UUID, status: 'pending', missingFields: [], hasDuplicateSuspicion: true, data }] });
    expect((await handleBatchDecision(dep, { batchId: UUID, body: lost, credentials: cred })).status).toBe(409);
  });

  it('a category that is not a name is a 422', async () => {
    const decide = (category: string) => handleBatchDecision(build(), { batchId: UUID, body: { mode: 'selected', ids: [UUID], categories: [{ proposal_id: UUID, category }] }, credentials: cred });
    expect((await decide('  ')).status).toBe(422);
    expect((await decide('Mercado')).status).toBe(404);
  });

  it('a name that is empty or longer than the column is a 422', async () => {
    const decide = (nickname: string) => handleBatchDecision(build(), { batchId: UUID, body: { mode: 'selected', ids: [UUID], third_parties: [{ proposal_id: UUID, nickname }] }, credentials: cred });
    expect((await decide('   ')).status).toBe(422);
    expect((await decide('a'.repeat(61))).status).toBe(422);
  });

  it('a line that may be something registered is a 409 with the question; an unreadable answer is a 422', async () => {
    const dep = build();
    const data = { type: 'expense', totalAmount: 5000, amount: 5000, date: '2027-01-04', description: 'Pix', paymentMethodId: 'acc', paymentMethodType: 'account', installments: 1, linkId: null, nicknameCounterpart: null, documentInstallment: null, source: 'pdf' };
    const bills = [{ id: UUID, description: 'Aluguel', amount: 5000, recurrence: 'monthly', dueDay: 7, dueMonth: null, start: '2026-01-01', end: null }];
    Object.assign(dep.decision, {
      batches: { batchProposals: async () => [{ id: UUID, status: 'pending', missingFields: [], hasDuplicateSuspicion: false, data }] },
      confirmation: { snapshot: { load: async () => ({ snapshot: { transactions: [], installments: [], incomes: [], bills }, dataVersion: 1 }) } },
    });
    const decide = (registry_answers: unknown) => handleBatchDecision(dep, { batchId: UUID, body: { mode: 'selected', ids: [UUID], acknowledged_duplicates: [], registry_answers }, credentials: cred });
    expect(await decide([])).toMatchObject({ status: 409, body: { error: { field: 'registry' }, items: [{ registered: { id: UUID, reference_month: '2027-01' } }] } });
    expect((await decide([{ proposal_id: UUID, registry: 'sim' }])).status).toBe(422);
  });

  it('accepts a statement with more than 500 checked lines', async () => {
    const r = await handleBatchDecision(build(), { batchId: UUID, body: { mode: 'selected', ids: Array.from({ length: 501 }, () => UUID) }, credentials: cred });
    expect(r.status).toBe(404); // past the validation: the fake has no such batch
  });
});
