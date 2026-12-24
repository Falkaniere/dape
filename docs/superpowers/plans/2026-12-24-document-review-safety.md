# Envio de PDF na Conversa: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** bloquear o chat enquanto o PDF é enviado e lido, e tornar reversível o descarte dos lançamentos lidos.

**Architecture:** o servidor ganha um caso de uso `reopenBatch`, que devolve as propostas descartadas ao estado pendente. O envio de um arquivo repetido informa o lote que pode ser reaberto. Na tela, a revisão passa a ter uma ação principal e "Desfazer", e um contexto React avisa o chat de que há um documento em leitura.

**Tech Stack:** Next.js 16, React 19, TypeScript, Zod, postgres.js, Vitest, Testing Library, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-22-document-review-safety-design.md`. Jonatas aprovou em 2026-12-24 com a opção "Desfazer depois".

## Global Constraints

- Partir da `main`. Não depender dos PRs 57 a 65.
- Sem migration.
- Identificadores, testes, comentários e commits em inglês; tudo o que a pessoa vê em PT-BR.
- `user_id` vem sempre da sessão. Nenhum dado financeiro em log.
- TDD: teste que falha, código mínimo, refatoração. Todo arquivo com lógica tem teste.
- Prazo para reabrir: 7 dias (`proposals.expires_at`), e só se nenhum lançamento do lote foi confirmado.
- Os comandos rodam na raiz do repositório. Em contêiner novo: `pnpm install --frozen-lockfile` e `apt-get update` antes dos testes com Postgres.

## Mapa de arquivos

| Arquivo (em `apps/web/`) | Papel |
|---|---|
| `src/server/use-cases/documents/assign-payment-method.ts` | substitui `assign-card.ts`; aceita conta ou cartão |
| `src/server/use-cases/documents/reopen-batch.ts` | novo; reabre o lote e recalcula duplicatas |
| `src/server/ports/batches-repository.ts` | novo port `BatchReopenRepository` |
| `src/app/api/batches/[id]/payment-method/route.ts` | substitui `card/route.ts` |
| `src/app/api/batches/[id]/reopen/route.ts` | nova rota |
| `src/components/documents/batch-review.tsx` | uma ação principal, "Descartar todos" e "Desfazer" |
| `src/components/documents/payment-method-step.tsx` | novo; pergunta a conta que faltou |
| `src/components/documents/document-busy.ts` | novo; contexto "documento em leitura" |

---

### Task 1: Atribuir conta ou cartão a um lote

**Files:**
- Create: `apps/web/src/server/use-cases/documents/assign-payment-method.ts` (com `git mv` de `assign-card.ts`)
- Create: `apps/web/src/app/api/batches/[id]/payment-method/route.ts` (com `git mv` de `card/route.ts`)
- Modify: `documents-handler.ts`, `pending-batch.ts`, `pay-statement.ts` (em `apps/web/src/server/use-cases/documents/`), `apps/web/src/components/first-run/statement-card-step.tsx`
- Test: `apps/web/test/server/use-cases/documents/statement-card.test.ts`, `documents-handler.test.ts`, `apps/web/test/integration/statement-import.int.test.ts`, `apps/web/test/components/first-run/statement-import.test.tsx`

**Interfaces:**
- Produces: `assignPaymentMethod(dep: BatchReadDependencies, claims: UserClaims, batchId: string, methodId: string): Promise<BatchItemsResult>`; `type BatchItemsResult = { type: 'batch'; batchId: string; items: ItemBatch[] } | { type: 'not_found' }`; `handlePaymentMethodAssignment`; `POST /api/batches/:id/payment-method` com `{ payment_method_id }`.

**DoD:** despesa e receita sem conta passam para a conta escolhida; cartão só recebe despesa; o parcelamento da fatura continua igual; o primeiro acesso usa a rota nova; a rota `/card` não existe mais.

- [ ] **Step 1: Renomear arquivos e referências**

```bash
cd apps/web
git mv src/server/use-cases/documents/assign-card.ts src/server/use-cases/documents/assign-payment-method.ts
mkdir -p 'src/app/api/batches/[id]/payment-method'
git mv 'src/app/api/batches/[id]/card/route.ts' 'src/app/api/batches/[id]/payment-method/route.ts'
git mv test/server/use-cases/documents/statement-card.test.ts test/server/use-cases/documents/assign-payment-method.test.ts
sed -i 's#documents/assign-card#documents/assign-payment-method#; s#\./assign-card#./assign-payment-method#; s/\bassignCard\b/assignPaymentMethod/g; s/\bAssignResult\b/BatchItemsResult/g; s/\bhandleCardAssignment\b/handlePaymentMethodAssignment/g; s/\bcard_id\b/payment_method_id/g' \
  src/server/use-cases/documents/{assign-payment-method,documents-handler,pending-batch,pay-statement}.ts \
  'src/app/api/batches/[id]/payment-method/route.ts' src/components/first-run/statement-card-step.tsx \
  test/server/use-cases/documents/{assign-payment-method,documents-handler}.test.ts \
  test/integration/statement-import.int.test.ts test/components/first-run/statement-import.test.tsx
sed -i 's#/api/batches/b1/card#/api/batches/b1/payment-method#g' test/components/first-run/statement-import.test.tsx
sed -i 's#/api/batches/${batchId}/card#/api/batches/${batchId}/payment-method#' src/components/first-run/statement-card-step.tsx
cd ../..
```

- [ ] **Step 2: Escrever os testes que falham**

Em `assign-payment-method.test.ts`, trocar o snapshot falso de `build` para incluir contas:

```ts
const ACCOUNT = 'a0000000-0000-4000-8000-000000000001';
// inside build():
    snapshot: { load: async () => ({ snapshot: { accounts: [{ id: ACCOUNT, name: 'Conta' }], cards, transactions, installments: [] } as unknown as Snapshot, dataVersion: 1 }) },
```

E acrescentar:

```ts
describe('assignPaymentMethod with an account', () => {
  const plain = { ...data, documentInstallment: null };

  it('takes expenses and income, and drops the card statement month', async () => {
    const { dep, updates } = build([{ ...line, data: plain }, { ...line, id: 'p2', data: { ...plain, type: 'income' } }]);
    const r = await assignPaymentMethod(dep, claims, 'b1', ACCOUNT);
    expect(updates).toHaveLength(2);
    for (const u of updates) expect(u).toMatchObject({ missing: [], data: { paymentMethodId: ACCOUNT, paymentMethodType: 'account', statementMonth: null, installments: 1 } });
    expect(r).toMatchObject({ type: 'batch', items: [{ status: 'pending' }, { status: 'pending' }] });
  });

  it('a card does not take income lines: they keep asking for an account', async () => {
    const { dep, updates } = build([{ ...line, data: { ...plain, type: 'income' } }]);
    const r = await assignPaymentMethod(dep, claims, 'b1', CARD);
    expect(updates).toEqual([]);
    expect(r).toMatchObject({ items: [{ status: 'needs_data' }] });
  });
});
```

Em `documents-handler.test.ts`, o snapshot falso passa a `{ snapshot: { accounts: [], cards: [] }, dataVersion: 1 }`.

- [ ] **Step 3: Rodar e ver falhar**

Run: `pnpm exec vitest run --project @dape/web apps/web/test/server/use-cases/documents/assign-payment-method.test.ts`
Expected: FAIL em "takes expenses and income" (resultado `not_found`).

- [ ] **Step 4: Implementar** `assign-payment-method.ts`

```ts
import type { Snapshot } from '@dape/core';
import type { BatchesRepository } from '../../ports/batches-repository';
import type { DbTransactionExecutor, UserClaims } from '../../ports/db-transaction-executor';
import type { ReaderSnapshot } from '../../ports/snapshot-repository';
import type { ProposalData } from '../../validation/transaction-input';
import { findSuspicions } from '../proposals/find-suspicions';
import { installmentsLeft } from '../proposals/statement-plan';
import { describeProposal } from './batch-items';
import type { ItemBatch } from './process-document';

export interface BatchReadDependencies {
  executor: DbTransactionExecutor;
  batches: BatchesRepository;
  snapshot: ReaderSnapshot;
}

export type BatchItemsResult = { type: 'batch'; batchId: string; items: ItemBatch[] } | { type: 'not_found' };

interface PaymentMethod {
  id: string;
  type: 'account' | 'card';
}

/** Only among the user's own records: a foreign id and a nonexistent one give the same answer. */
function methodOf(snapshot: Snapshot, id: string): PaymentMethod | null {
  if (snapshot.cards.some((c) => c.id === id)) return { id, type: 'card' };
  if (snapshot.accounts.some((a) => a.id === id)) return { id, type: 'account' };
  return null;
}

function accepts(method: PaymentMethod, data: ProposalData): boolean {
  if (data.paymentMethodId !== null) return false;
  return data.type === 'expense' || (data.type === 'income' && method.type === 'account');
}

/** The line now belongs to the payment method; on a card, an installment line becomes the whole purchase. */
function onMethod(data: ProposalData, method: PaymentMethod): ProposalData {
  const base: ProposalData = { ...data, paymentMethodId: method.id, paymentMethodType: method.type };
  if (method.type === 'account') return { ...base, statementMonth: null };
  const plan = data.documentInstallment;
  if (plan === null || plan.total > 120 || data.amount === null || data.installments > 1) return base;
  const total = data.amount * installmentsLeft(plan);
  return { ...base, installments: plan.total, amount: total, totalAmount: total };
}

/** Puts the lines that were read without a payment method on an account or card of the user. */
export async function assignPaymentMethod(dep: BatchReadDependencies, claims: UserClaims, batchId: string, methodId: string): Promise<BatchItemsResult> {
  return dep.executor.withUserDbTransaction(
    claims,
    async (tx): Promise<BatchItemsResult> => {
      const lines = await dep.batches.batchProposals(tx, batchId);
      const { snapshot } = await dep.snapshot.load(tx);
      const method = methodOf(snapshot, methodId);
      if (lines === null || method === null) return { type: 'not_found' };

      const items: ItemBatch[] = [];
      for (const line of lines.filter((l) => l.status === 'pending')) {
        const data = line.data as ProposalData;
        if (!accepts(method, data)) {
          items.push(describeProposal(line));
          continue;
        }
        const next = onMethod(data, method);
        const missingFields = line.missingFields.filter((f) => f !== 'paymentMethod');
        const duplicateOf = findSuspicions(next, snapshot)[0]?.transactionId ?? null;
        await dep.batches.updateProposal(tx, line.id, next, missingFields, duplicateOf);
        items.push(describeProposal({ ...line, data: next, missingFields, hasDuplicateSuspicion: duplicateOf !== null }));
      }
      return { type: 'batch', batchId, items };
    },
    { write: true },
  );
}
```

Em `documents-handler.ts`, renomear `bodyCard` para `bodyPaymentMethod`, trocar a mensagem de 422 por `'Escolha a conta ou o cartão do documento.'` e o comentário por `/** POST /api/batches/:id/payment-method: the lines read without a payment method go to this account or card. */`.

- [ ] **Step 5: Rodar e ver passar**

Run: `pnpm exec vitest run --project @dape/web apps/web/test/server/use-cases/documents apps/web/test/components/first-run && pnpm typecheck && pnpm lint`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add -A apps/web && git commit -m "refactor(web): assign an account or a card to a document batch"
```

---

### Task 2: Reabrir um lote descartado

**Files:**
- Modify: `apps/web/src/server/ports/batches-repository.ts`, `apps/web/src/server/adapters/db/batches-repository-sql.ts`, `apps/web/src/server/use-cases/documents/documents-handler.ts`, `apps/web/src/server/documents-composition.ts`
- Create: `apps/web/src/server/use-cases/documents/reopen-batch.ts`, `apps/web/src/app/api/batches/[id]/reopen/route.ts`
- Test: `apps/web/test/server/use-cases/documents/reopen-batch.test.ts`, `documents-handler.test.ts`, `apps/web/test/integration/reopen-batch.int.test.ts`

**Interfaces:**
- Consumes: `BatchReadDependencies`, `BatchItemsResult` (Task 1).
- Produces: `BatchReopenRepository { reopenableId(tx, documentId): Promise<string | null>; reopen(tx, batchId): Promise<boolean> }`; `reopenBatch(dep: ReopenDependencies, claims, batchId): Promise<BatchItemsResult>`; `POST /api/batches/:id/reopen` → 200 `{ type: 'batch', batchId, items }` ou 404.

**DoD:** descartar e reabrir devolve as linhas; lote com confirmação, de outra pessoa ou vencido responde 404; repetir não muda nada; o prazo de exclusão do arquivo não é estendido.

- [ ] **Step 1: Escrever o teste unitário** `reopen-batch.test.ts`

```ts
import { describe, expect, it } from 'vitest';
import type { Snapshot } from '@dape/core';
import { reopenBatch } from '@/server/use-cases/documents/reopen-batch';
import type { ReopenDependencies } from '@/server/use-cases/documents/reopen-batch';
import type { BatchProposal } from '@/server/ports/batches-repository';
import type { ProposalData } from '@/server/validation/transaction-input';

const claims = { sub: 'u', role: 'authenticated' as const };
const data: ProposalData = {
  type: 'expense', amount: 5000, totalAmount: 5000, description: 'Mercado', date: '2027-01-04', paymentMethodId: 'acc', paymentMethodType: 'account',
  destinationId: null, installments: 1, interestPpm: null, category: null, reversedId: null, linkId: null, linkType: null, nicknameCounterpart: null,
  source: 'pdf', kind: 'transaction', transactionProposalId: null, documentInstallment: null, statementMonth: null,
};
const line: BatchProposal = { id: 'p1', status: 'pending', missingFields: [], hasDuplicateSuspicion: false, data };

function build(reopened: boolean, transactions: unknown[] = [], lines: BatchProposal[] = [line]) {
  const updates: { id: string; duplicateOf: string | null }[] = [];
  const dep = {
    executor: { withUserDbTransaction: async (_c: unknown, fn: (tx: never) => Promise<unknown>) => fn({} as never) },
    batches: {
      reopen: async () => reopened,
      batchProposals: async () => lines,
      updateProposal: async (_t: never, id: string, _d: unknown, _m: unknown, duplicateOf: string | null) => void updates.push({ id, duplicateOf }),
    },
    snapshot: { load: async () => ({ snapshot: { accounts: [], cards: [], transactions, installments: [] } as unknown as Snapshot, dataVersion: 1 }) },
  } as unknown as ReopenDependencies;
  return { dep, updates };
}

describe('reopenBatch', () => {
  it('gives back the lines, checked as in the first review', async () => {
    const { dep, updates } = build(true);
    expect(await reopenBatch(dep, claims, 'b1')).toMatchObject({ type: 'batch', batchId: 'b1', items: [{ proposalId: 'p1', checkedByDefault: true }] });
    expect(updates).toEqual([]);
  });

  it('is not found when the batch cannot be reopened', async () => {
    expect(await reopenBatch(build(false).dep, claims, 'b1')).toEqual({ type: 'not_found' });
  });

  it('unchecks a line recorded by hand after the discard', async () => {
    const manual = { id: 't1', accountId: 'acc', cardId: null, totalAmount: 5000, date: '2027-01-04', description: 'Mercado', source: 'manual', externalId: null };
    const { dep, updates } = build(true, [manual]);
    expect(await reopenBatch(dep, claims, 'b1')).toMatchObject({ items: [{ checkedByDefault: false, duplicateSuspicions: [expect.any(String)] }] });
    expect(updates).toEqual([{ id: 'p1', duplicateOf: 't1' }]);
  });

  it('clears a suspicion whose transaction was undone', async () => {
    const { dep, updates } = build(true, [], [{ ...line, hasDuplicateSuspicion: true }]);
    expect(await reopenBatch(dep, claims, 'b1')).toMatchObject({ items: [{ checkedByDefault: true }] });
    expect(updates).toEqual([{ id: 'p1', duplicateOf: null }]);
  });
});
```

Em `documents-handler.test.ts`, importar `handleBatchReopening`, acrescentar a `build` a chave `reopening` e o teste:

```ts
    reopening: {
      executor: { withUserDbTransaction: async (_c: unknown, fn: (tx: never) => Promise<unknown>) => fn({} as never) },
      batches: { reopen: async () => false },
    },
```

```ts
describe('handleBatchReopening', () => {
  it('without a session → 401; invalid id or a batch that cannot be reopened → 404', async () => {
    expect((await handleBatchReopening(build(false), { batchId: UUID, credentials: cred })).status).toBe(401);
    expect((await handleBatchReopening(build(), { batchId: 'x', credentials: cred })).status).toBe(404);
    expect((await handleBatchReopening(build(), { batchId: UUID, credentials: cred })).status).toBe(404);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `pnpm exec vitest run --project @dape/web apps/web/test/server/use-cases/documents`
Expected: FAIL, `reopen-batch` não existe.

- [ ] **Step 3: Implementar**

No fim de `ports/batches-repository.ts`:

```ts
/** A batch can be reopened while its proposals have not expired and none was confirmed. Confirmed lines are undone one by one. */
export interface BatchReopenRepository {
  /** The latest batch read from this document that can still be reviewed, if any. */
  reopenableId(tx: Tx, documentId: string): Promise<string | null>;
  /** Discarded proposals become pending again. `false` when the batch is not the user's or cannot be reopened. Idempotent. */
  reopen(tx: Tx, batchId: string): Promise<boolean>;
}
```

Em `batches-repository-sql.ts`, `implements BatchesRepository, BatchReopenRepository` (importar o tipo) e:

```ts
  async reopenableId(tx: Tx, documentId: string): Promise<string | null> {
    const [batch] = await sqlOf(tx)<{ id: string }[]>`
      select b.id from app.batches b where b.document_id = ${documentId}
        and exists (select 1 from app.proposals p where p.batch_id = b.id and p.status in ('pending', 'discarded') and p.expires_at > now())
        and not exists (select 1 from app.proposals p where p.batch_id = b.id and p.status = 'confirmed')
      order by b.created_at desc limit 1`;
    return batch?.id ?? null;
  }

  async reopen(tx: Tx, batchId: string): Promise<boolean> {
    const sql = sqlOf(tx);
    const [batch] = await sql<{ documentId: string }[]>`select document_id as "documentId" from app.batches where id = ${batchId}`;
    if (!batch || (await this.reopenableId(tx, batch.documentId)) !== batchId) return false;
    await sql`update app.proposals set status = 'pending' where batch_id = ${batchId} and status = 'discarded' and expires_at > now()`;
    await sql`update app.batches set decided_at = null where id = ${batchId}`;
    return true;
  }
```

`reopen-batch.ts`:

```ts
import type { BatchReopenRepository, BatchesRepository } from '../../ports/batches-repository';
import type { DbTransactionExecutor, UserClaims } from '../../ports/db-transaction-executor';
import type { ReaderSnapshot } from '../../ports/snapshot-repository';
import type { ProposalData } from '../../validation/transaction-input';
import { findSuspicions } from '../proposals/find-suspicions';
import type { BatchItemsResult } from './assign-payment-method';
import { describeProposal } from './batch-items';
import type { ItemBatch } from './process-document';

export interface ReopenDependencies {
  executor: DbTransactionExecutor;
  batches: BatchReopenRepository & Pick<BatchesRepository, 'batchProposals' | 'updateProposal'>;
  snapshot: ReaderSnapshot;
}

/**
 * Undoes a discard (or resumes a review left halfway) without reading the document again.
 * Duplicates are checked again: something may have been recorded by hand in the meantime.
 * The file keeps its deletion date, because the review only needs the stored proposals.
 */
export async function reopenBatch(dep: ReopenDependencies, claims: UserClaims, batchId: string): Promise<BatchItemsResult> {
  return dep.executor.withUserDbTransaction(
    claims,
    async (tx): Promise<BatchItemsResult> => {
      if (!(await dep.batches.reopen(tx, batchId))) return { type: 'not_found' };
      const lines = (await dep.batches.batchProposals(tx, batchId)) ?? [];
      const { snapshot } = await dep.snapshot.load(tx);
      const items: ItemBatch[] = [];
      for (const line of lines.filter((l) => l.status === 'pending')) {
        const duplicateOf = findSuspicions(line.data as ProposalData, snapshot)[0]?.transactionId ?? null;
        if (duplicateOf !== null || line.hasDuplicateSuspicion) await dep.batches.updateProposal(tx, line.id, line.data, line.missingFields, duplicateOf);
        items.push(describeProposal({ ...line, hasDuplicateSuspicion: duplicateOf !== null }));
      }
      return { type: 'batch', batchId, items };
    },
    { write: true },
  );
}
```

Em `documents-handler.ts`, importar `reopenBatch` e `ReopenDependencies`, acrescentar `reopening: ReopenDependencies;` a `DocumentsHandlerDependencies` e:

```ts
/** POST /api/batches/:id/reopen: undoes the discard of the whole batch. */
export async function handleBatchReopening(
  dep: DocumentsHandlerDependencies,
  req: { batchId: string; credentials: RequestCredentials },
): Promise<ResponseHttp> {
  const claims = await getRequestUser(req.credentials, dep.verifier);
  if (claims === null) return WITHOUT_SESSION;
  if (!UUID.test(req.batchId)) return NOT_FOUND;
  const r = await reopenBatch(dep.reopening, claims, req.batchId);
  return r.type === 'not_found' ? NOT_FOUND : { status: 200, body: r };
}
```

Em `documents-composition.ts`, dentro de `handler = { … }`:

```ts
    reopening: { executor: base.executor, batches, snapshot: proposals.snapshot },
```

`src/app/api/batches/[id]/reopen/route.ts`:

```ts
import { NextResponse } from 'next/server';
import { handleBatchReopening } from '@/server/use-cases/documents/documents-handler';
import { documentsDependencies } from '@/server/documents-composition';
import { credentialsOf } from '@/server/http/credentials';

export const runtime = 'nodejs';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const { id } = await context.params;
  const r = await handleBatchReopening(documentsDependencies(), { batchId: id, credentials: credentialsOf(request) });
  return NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}
```

- [ ] **Step 4: Escrever a integração** `apps/web/test/integration/reopen-batch.int.test.ts`

```ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createConnection } from '@/server/adapters/db/connection';
import type { DbConnection } from '@/server/adapters/db/connection';
import { PostgresDbTransactionExecutor } from '@/server/adapters/db/with-user-db-transaction';
import { BatchesRepositorySql } from '@/server/adapters/db/batches-repository-sql';
import { ProposalsRepositoryDrizzle } from '@/server/adapters/db/proposals-repository-drizzle';
import { SnapshotRepositoryDrizzle } from '@/server/adapters/db/snapshot-repository-drizzle';
import { TransactionsRepositoryDrizzle } from '@/server/adapters/db/transactions-repository-drizzle';
import { decideBatch } from '@/server/use-cases/documents/decide-batch';
import { reopenBatch } from '@/server/use-cases/documents/reopen-batch';
import { newId } from '@/server/infra/ids';
import { SaoPauloClock } from '@/server/infra/sao-paulo-clock';

const A = 'aa999999-9999-4999-8999-999999999991';
const B = 'aa999999-9999-4999-8999-999999999992';
const ACCOUNT = 'ca999999-0000-4000-8000-000000000001';
const claimsOf = (sub: string) => ({ sub, role: 'authenticated' as const });
const clock = new SaoPauloClock(() => new Date('2027-01-05T15:00:00Z'));
const batches = new BatchesRepositorySql();
const snapshot = new SnapshotRepositoryDrizzle();
let admin: DbConnection;
let executor: PostgresDbTransactionExecutor;

const dataOf = (description: string, amount: number) => ({
  type: 'expense', amount, totalAmount: amount, description, date: '2027-01-04', paymentMethodId: ACCOUNT, paymentMethodType: 'account', destinationId: null,
  installments: 1, interestPpm: null, category: null, reversedId: null, linkId: null, linkType: null, nicknameCounterpart: null, source: 'pdf',
  kind: 'transaction', transactionProposalId: null, documentInstallment: null, statementMonth: null,
});

async function seed(sha: string): Promise<{ documentId: string; batchId: string }> {
  const [documentId, batchId] = [newId(), newId()];
  await admin`insert into app.documents (id, user_id, path, mime, bytes, sha256, status, delete_at)
    values (${documentId}, ${A}, ${`${A}/${documentId}`}, 'application/pdf', 10, ${sha.repeat(64)}, 'processed', now() + interval '7 days')`;
  await admin`insert into app.batches (id, user_id, document_id, source) values (${batchId}, ${A}, ${documentId}, 'pdf')`;
  for (const [text, amount] of [[`MERCADO ${sha}`, 5000], [`POSTO ${sha}`, 7000]] as const) {
    await admin`insert into app.proposals (user_id, batch_id, data) values (${A}, ${batchId}, ${JSON.stringify(dataOf(text, amount))}::text::jsonb)`;
  }
  return { documentId, batchId };
}
const decide = (batchId: string, mode: 'all' | 'discard') => decideBatch(
  { executor, batches, clock, confirmation: { proposals: new ProposalsRepositoryDrizzle(), transactions: new TransactionsRepositoryDrizzle(), snapshot, clock, ids: newId } },
  claimsOf(A), batchId, { mode },
);
const reopen = (batchId: string, user = A) => reopenBatch({ executor, batches, snapshot }, claimsOf(user), batchId);

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TESTE'] as string;
  admin = createConnection(url, 2);
  executor = new PostgresDbTransactionExecutor(createConnection(url, 4));
  await admin`insert into auth.users (id, email) values (${A}, 'aa9a@test.dev'), (${B}, 'aa9b@test.dev')`;
  await admin`insert into app.accounts (id, user_id, name, type) values (${ACCOUNT}, ${A}, 'Conta A', 'checking')`;
});
afterAll(async () => {
  await admin.end();
});

describe('reopening a batch (integration)', () => {
  it('discard, reopen twice and confirm; the file keeps the deletion date of the discard', async () => {
    const { documentId, batchId } = await seed('1');
    expect(await decide(batchId, 'discard')).toMatchObject({ confirmed: 0, discarded: 2 });
    const [before] = await admin`select delete_at from app.documents where id = ${documentId}`;

    expect(await reopen(batchId)).toMatchObject({ type: 'batch', items: [{ checkedByDefault: true }, { checkedByDefault: true }] });
    expect(await reopen(batchId)).toMatchObject({ type: 'batch', items: [{}, {}] });
    const [after] = await admin`select delete_at from app.documents where id = ${documentId}`;
    expect(after?.['delete_at']).toEqual(before?.['delete_at']);
    const [batch] = await admin`select decided_at from app.batches where id = ${batchId}`;
    expect(batch?.['decided_at']).toBeNull();

    expect(await decide(batchId, 'all')).toMatchObject({ confirmed: 2, discarded: 0 });
    expect(await reopen(batchId)).toEqual({ type: 'not_found' });
  });

  it('another user\'s batch and an expired one are not found', async () => {
    const { documentId, batchId } = await seed('2');
    await decide(batchId, 'discard');
    expect(await reopen(batchId, B)).toEqual({ type: 'not_found' });
    const find = (user: string) => executor.withUserDbTransaction(claimsOf(user), (tx) => batches.reopenableId(tx, documentId));
    expect(await find(A)).toBe(batchId);
    expect(await find(B)).toBeNull();

    await admin`update app.proposals set expires_at = now() - interval '1 minute' where batch_id = ${batchId}`;
    expect(await reopen(batchId)).toEqual({ type: 'not_found' });
    expect(await find(A)).toBeNull();
  });
});
```

- [ ] **Step 5: Rodar tudo da tarefa**

Run: `pnpm exec vitest run --project @dape/web apps/web/test/server/use-cases/documents && pnpm typecheck && pnpm lint`
Expected: PASS.
Run: `pnpm exec vitest run --project @dape/web-integration reopen-batch statement-import`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add -A apps/web && git commit -m "feat(web): reopen a discarded document batch"
```

---

### Task 3: Arquivo repetido informa o lote que pode ser reaberto

**Files:**
- Modify: `apps/web/src/server/use-cases/documents/start-upload.ts`, `handle-upload.ts`, `apps/web/src/server/documents-composition.ts`
- Test: `start-upload.test.ts`, `handle-upload.test.ts`

**Interfaces:**
- Consumes: `BatchReopenRepository.reopenableId` (Task 2).
- Produces: `POST /api/documents` repetido → `{ duplicate: true, document_id, batch_id: string | null, message }`.

**DoD:** arquivo repetido com lote reabrível traz `batch_id`; sem lote, traz `null` e a mensagem atual; nada é guardado de novo.

- [ ] **Step 1: Escrever os testes que falham**

Em `start-upload.test.ts`, acrescentar ao `dep` de `build()` a linha abaixo, trocar as duas expectativas de `duplicate` para incluir `batchId: null` e somar o teste:

```ts
    batches: { reopenableId: async (): Promise<string | null> => null },
```

```ts
  it('the same file whose review can be reopened: says which batch', async () => {
    const m = build();
    await startUpload(m.dep, CLAIMS, 'jwt', pdf);
    m.dep.batches.reopenableId = async () => 'batch-1';
    expect(await startUpload(m.dep, CLAIMS, 'jwt', pdf)).toEqual({ type: 'duplicate', documentId: 'doc-1', batchId: 'batch-1' });
    expect(m.stored).toHaveLength(1);
  });
```

Em `handle-upload.test.ts`, acrescentar `batches: { reopenableId: async () => 'batch-1' },` ao `upload` falso e o teste:

```ts
  it('repeated file → 200 with the batch to reopen', async () => {
    const m = build();
    m.dep.upload.documents.findByHash = async () => ({ id: 'doc-9', status: 'processed' });
    expect(await handleUpload(m.dep, { bytes: pdf, credentials: cred })).toEqual({
      status: 200, body: { duplicate: true, document_id: 'doc-9', batch_id: 'batch-1', message: 'Este arquivo já foi enviado.' },
    });
  });
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `pnpm exec vitest run --project @dape/web apps/web/test/server/use-cases/documents/start-upload.test.ts apps/web/test/server/use-cases/documents/handle-upload.test.ts`
Expected: FAIL, falta `batchId`/`batch_id`.

- [ ] **Step 3: Implementar**

Em `start-upload.ts`:

```ts
import type { BatchReopenRepository } from '../../ports/batches-repository';
// DependenciesUpload:
  batches: Pick<BatchReopenRepository, 'reopenableId'>;
// ResultUpload:
  | { type: 'duplicate'; documentId: string; batchId: string | null }
```

Trocar `if (existing) return { type: 'duplicate', documentId: existing.id };` por:

```ts
  if (existing) {
    const batchId = await dep.executor.withUserDbTransaction(claims, (tx) => dep.batches.reopenableId(tx, existing.id));
    return { type: 'duplicate', documentId: existing.id, batchId };
  }
```

E o retorno do vencedor da corrida por `{ type: 'duplicate', documentId: winner?.id ?? documentId, batchId: null }` (acabou de ser enviado, ainda não tem lote).

Em `handle-upload.ts`, no caso `duplicate`:

```ts
    case 'duplicate': return { status: 200, body: { duplicate: true, document_id: r.documentId, batch_id: r.batchId, message: 'Este arquivo já foi enviado.' } };
```

Em `documents-composition.ts`, acrescentar `batches: new BatchesRepositorySql()` ao objeto `upload`.

- [ ] **Step 4: Rodar e ver passar**

Run: `pnpm exec vitest run --project @dape/web apps/web/test/server/use-cases/documents && pnpm typecheck && pnpm lint`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A apps/web && git commit -m "feat(web): a repeated upload points to the batch that can be reopened"
```

---

### Task 4: Revisão com uma ação principal e "Desfazer"

**Files:**
- Modify: `apps/web/src/components/documents/batch-review.tsx`
- Test: `apps/web/test/components/documents/batch-review.test.tsx`, `apps/web/test/components/offline.test.tsx`, `apps/web/test/components/first-run/statement-import.test.tsx`

**Interfaces:**
- Consumes: `POST /api/batches/:id/reopen` (Task 2).
- Produces: `BatchReview` mantém as mesmas props (`batch`, `onDecide?`, `send?`).

**DoD:** só um botão anota, com a contagem; com zero marcadas fica desabilitado; "Descartar todos" fica separado; depois do descarte total, "Desfazer" devolve a revisão; a falha do "Desfazer" mostra o erro e mantém o botão.

- [ ] **Step 1: Ajustar os testes**

Em `batch-review.test.tsx`, substituir os três últimos testes por:

```tsx
  it('the main button counts the checked lines and sends only them; the unchecked ones are announced', async () => {
    const send = vi.fn<typeof fetch>(async () => json(200, { confirmed: 2, discarded: 1 }));
    const onDecide = vi.fn();
    const user = userEvent.setup();
    render(<BatchReview batch={batch()} send={send} onDecide={onDecide} />);
    expect(screen.getByRole('button', { name: 'Anotar 1 lançamento' })).toBeEnabled();
    expect(screen.getByText('2 linhas desmarcadas não serão anotadas.')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: /MERCADO/ }));
    expect(screen.getByText('1 linha desmarcada não será anotada.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Anotar 2 lançamentos' }));
    const [url, init] = send.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/batches/l1/decide');
    expect(JSON.parse(init.body as string)).toEqual({ mode: 'selected', ids: ['p1', 'p2'] });
    expect(await screen.findByRole('status')).toHaveTextContent('2 lançamento(s) anotado(s) e 1 descartado(s).');
    expect(screen.queryByRole('button', { name: 'Desfazer' })).toBeNull();
    expect(onDecide).toHaveBeenCalledWith({ confirmed: 2, discarded: 1 });
  });

  it('with nothing checked the main button is disabled, so it can never discard everything', () => {
    render(<BatchReview batch={batch({ items: batch().items.slice(1) })} />);
    expect(screen.getByRole('button', { name: 'Anotar 0 lançamentos' })).toBeDisabled();
  });

  it('"Descartar todos" can be undone: the review comes back with what the server returns', async () => {
    const send = vi.fn<typeof fetch>(async (url) => String(url).endsWith('/reopen')
      ? json(200, { type: 'batch', batchId: 'l1', items: [batch().items[0]] })
      : json(200, { confirmed: 0, discarded: 3 }));
    const user = userEvent.setup();
    render(<BatchReview batch={batch()} send={send} />);
    await user.click(screen.getByRole('button', { name: 'Descartar todos' }));
    expect(JSON.parse((send.mock.calls[0]?.[1] as RequestInit).body as string)).toEqual({ mode: 'discard' });
    expect(await screen.findByRole('status')).toHaveTextContent('Nenhum lançamento foi anotado.');
    await user.click(screen.getByRole('button', { name: 'Desfazer' }));
    expect(await screen.findByRole('button', { name: 'Anotar 1 lançamento' })).toBeEnabled();
    expect(send.mock.calls[1]?.[0]).toBe('/api/batches/l1/reopen');
  });

  it('server errors become an alert and the buttons stay available', async () => {
    let calls = 0;
    const send = vi.fn<typeof fetch>(async () => (++calls === 2 ? json(200, { confirmed: 0, discarded: 3 }) : json(500, { error: { message: 'Tente de novo.' } })));
    const user = userEvent.setup();
    render(<BatchReview batch={batch({ reconciliation: { type: 'without_total' } })} send={send} />);
    await user.click(screen.getByRole('button', { name: 'Descartar todos' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Tente de novo.');
    await user.click(screen.getByRole('button', { name: 'Descartar todos' }));
    await user.click(await screen.findByRole('button', { name: 'Desfazer' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Tente de novo.');
    expect(screen.getByRole('button', { name: 'Desfazer' })).toBeEnabled();
  });
```

Nos outros dois arquivos:

```bash
sed -i "s/'Confirmar todas'/'Anotar 1 lançamento'/" apps/web/test/components/first-run/statement-import.test.tsx
sed -i "s/name: 'Descartar' /name: 'Descartar todos' /" apps/web/test/components/offline.test.tsx
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `pnpm exec vitest run --project @dape/web apps/web/test/components/documents/batch-review.test.tsx`
Expected: FAIL, não há botão "Anotar 1 lançamento".

- [ ] **Step 3: Implementar.** Os tipos do topo do arquivo ficam iguais. Importar `BUTTON_CONTORNO, BUTTON_TEXT` e substituir a função:

```tsx
const checkedByDefault = (items: ItemReview[]): ReadonlySet<string> => new Set(items.filter((i) => i.checkedByDefault).map((i) => i.proposalId));
const post = (body?: unknown): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });

/**
 * Batch review: duplicates and incomplete lines start UNCHECKED; the difference from the document total comes from code.
 * One main action records what is checked. Discarding everything can be undone.
 */
export function BatchReview({ batch, onDecide, send = (...a) => fetch(...a) }: Props) {
  const [items, setItems] = useState(batch.items);
  const [checked, setChecked] = useState(() => checkedByDefault(batch.items));
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ confirmed: number; discarded: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  function toggle(id: string) {
    setChecked((current) => {
      const newItem = new Set(current);
      if (!newItem.delete(id)) newItem.add(id);
      return newItem;
    });
  }

  async function decide(body: { mode: 'discard' } | { mode: 'selected'; ids: string[] }) {
    if (busy) return;
    setBusy(true);
    setError(null);
    const r = await requestJson<{ confirmed: number; discarded: number }>(send, `/api/batches/${batch.batchId}/decide`, post(body));
    setBusy(false);
    if (!r.ok) return setError(r.body.error?.message ?? 'Não deu para concluir agora.');
    const decided = { confirmed: r.body.confirmed ?? 0, discarded: r.body.discarded ?? 0 };
    setResult(decided);
    onDecide?.(decided);
  }

  async function undoDiscard() {
    if (busy) return;
    setBusy(true);
    setError(null);
    const r = await requestJson<{ items: ItemReview[] }>(send, `/api/batches/${batch.batchId}/reopen`, post());
    setBusy(false);
    if (!r.ok || !r.body.items) return setError(r.body.error?.message ?? 'Não deu para desfazer agora.');
    setItems(r.body.items);
    setChecked(checkedByDefault(r.body.items));
    setResult(null);
  }

  if (result !== null && result.confirmed > 0) return <p role="status">{result.confirmed} lançamento(s) anotado(s) e {result.discarded} descartado(s).</p>;
  if (result !== null) {
    return (
      <div className="flex flex-col gap-3">
        <p role="status" className="m-0">Nenhum lançamento foi anotado.</p>
        <button type="button" disabled={busy} onClick={() => void undoDiscard()} className={BUTTON_CONTORNO}>Desfazer</button>
        {error !== null && <p role="alert" className="m-0">{error}</p>}
      </div>
    );
  }

  const unchecked = items.length - checked.size;
  return (
    <section aria-label="Revisão do documento" className="flex flex-col gap-3">
      {batch.reconciliation?.type === 'reconciled' && <p role="status">A soma das linhas fecha com o total do documento ({batch.reconciliation.total}).</p>}
      {batch.reconciliation?.type === 'difference' && <p role="alert">{batch.reconciliation.warning}</p>}
      {batch.reconciliation?.type === 'without_total' && <p>O documento não trouxe um total para conferir.</p>}
      {batch.warnings.map((a) => <p key={a} className="text-sm text-muted">{a}</p>)}
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {items.map((item) => (
          <li key={item.proposalId} className="flex flex-col gap-1 rounded-2xl bg-white p-3">
            <label className="flex min-h-11 items-start gap-2">
              <input type="checkbox" className="mt-0.5 size-5 flex-none accent-plum" checked={checked.has(item.proposalId)} disabled={item.status === 'needs_data'} onChange={() => toggle(item.proposalId)} />
              <span className="font-bold">{item.summary || 'Linha sem resumo'}</span>
            </label>
            {item.duplicateSuspicions.map((s) => <p key={s} className="text-sm">⚠ {s}</p>)}
            {item.missing.map((f) => <p key={f.field} className="text-sm">Falta: {f.question}</p>)}
          </li>
        ))}
      </ul>
      {unchecked > 0 && (
        <p className="m-0 text-sm text-muted">{unchecked === 1 ? '1 linha desmarcada não será anotada.' : `${unchecked} linhas desmarcadas não serão anotadas.`}</p>
      )}
      <Button className="h-12" disabled={busy || checked.size === 0} onClick={() => void decide({ mode: 'selected', ids: [...checked] })}>
        {checked.size === 1 ? 'Anotar 1 lançamento' : `Anotar ${checked.size} lançamentos`}
      </Button>
      <button type="button" disabled={busy} onClick={() => void decide({ mode: 'discard' })} className={`${BUTTON_TEXT} mt-3`}>Descartar todos</button>
      {error !== null && <p role="alert">{error}</p>}
    </section>
  );
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `pnpm exec vitest run --project @dape/web apps/web/test/components && pnpm typecheck && pnpm lint`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A apps/web && git commit -m "feat(web): one main action in the document review, and undo for a discard"
```

---

### Task 5: Chat bloqueado enquanto o documento é enviado e lido

**Files:**
- Create: `apps/web/src/components/documents/document-busy.ts`
- Modify: `apps/web/src/components/chat/message-field.tsx`, `apps/web/src/components/chat/chat-client.tsx`
- Test: `apps/web/test/components/documents/document-busy.test.tsx`, `message-field.test.tsx`, `chat-client.test.tsx`

**Interfaces:**
- Produces: `DocumentBusyContext: Context<(busy: boolean) => void>`; `useReportDocumentBusy(busy: boolean): void`; prop `waiting?: string | null` em `MessageField`.

**DoD:** com documento ocupado, campo, Enviar e clipe ficam desabilitados, e o campo mostra "Lendo o documento…"; o texto digitado não se perde; fechar o clipe não desmonta o painel.

- [ ] **Step 1: Escrever os testes que falham**

`document-busy.test.tsx`:

```tsx
// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DocumentBusyContext, useReportDocumentBusy } from '@/components/documents/document-busy';

function Probe({ busy }: { busy: boolean }) {
  useReportDocumentBusy(busy);
  return null;
}

describe('useReportDocumentBusy', () => {
  it('reports each change, and frees the chat when it unmounts', () => {
    const report = vi.fn();
    const ui = (busy: boolean) => <DocumentBusyContext value={report}><Probe busy={busy} /></DocumentBusyContext>;
    const { rerender, unmount } = render(ui(true));
    expect(report).toHaveBeenLastCalledWith(true);
    rerender(ui(false));
    expect(report).toHaveBeenLastCalledWith(false);
    rerender(ui(true));
    unmount();
    expect(report).toHaveBeenLastCalledWith(false);
  });

  it('does nothing outside the chat', () => {
    expect(() => render(<Probe busy />)).not.toThrow();
  });
});
```

Em `message-field.test.tsx`:

```tsx
  it('while waiting, field, send and paperclip are disabled, and the typed text is kept', async () => {
    const props = { onSend: vi.fn(), onAnexar: vi.fn() };
    const { rerender } = render(<MessageField {...props} />);
    await userEvent.setup().type(screen.getByLabelText('Mensagem'), 'mercado 10');
    rerender(<MessageField {...props} waiting="Lendo o documento…" />);
    expect(screen.getByLabelText('Mensagem')).toBeDisabled();
    expect(screen.getByLabelText('Mensagem')).toHaveValue('mercado 10');
    expect(screen.getByLabelText('Mensagem')).toHaveAttribute('placeholder', 'Lendo o documento…');
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Enviar foto ou PDF' })).toBeDisabled();
    rerender(<MessageField {...props} />);
    expect(screen.getByLabelText('Mensagem')).toBeEnabled();
  });
```

Em `chat-client.test.tsx`, importar `useReportDocumentBusy` e `useState`, trocar o teste do clipe e acrescentar o do bloqueio:

```tsx
  it('the paperclip shows and hides the panel without losing what is in it', async () => {
    const user = userEvent.setup();
    render(<ChatClient messages={[]} paymentMethods={paymentMethods} attachment={<input aria-label="painel de anexo" />} />);
    expect(screen.getByLabelText('painel de anexo')).not.toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Enviar foto ou PDF' }));
    await user.type(screen.getByLabelText('painel de anexo'), 'abc');
    await user.click(screen.getByRole('button', { name: 'Enviar foto ou PDF' }));
    expect(screen.getByLabelText('painel de anexo')).not.toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Enviar foto ou PDF' }));
    expect(screen.getByLabelText('painel de anexo')).toHaveValue('abc');
  });

  it('a document being read blocks the message field until it ends', async () => {
    function Reader() {
      const [busy, setBusy] = useState(false);
      useReportDocumentBusy(busy);
      return <button type="button" onClick={() => setBusy(!busy)}>ler</button>;
    }
    const user = userEvent.setup();
    render(<ChatClient messages={[]} paymentMethods={paymentMethods} attachment={<Reader />} />);
    await user.click(screen.getByRole('button', { name: 'Enviar foto ou PDF' }));
    await user.click(screen.getByRole('button', { name: 'ler' }));
    expect(screen.getByLabelText('Mensagem')).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'ler' }));
    expect(screen.getByLabelText('Mensagem')).toBeEnabled();
  });
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `pnpm exec vitest run --project @dape/web apps/web/test/components/chat apps/web/test/components/documents/document-busy.test.tsx`
Expected: FAIL, `document-busy` não existe.

- [ ] **Step 3: Implementar**

`document-busy.ts`:

```ts
'use client';

import { createContext, useContext, useEffect } from 'react';

/** The chat gives this callback to whatever is in the attachment panel; outside the chat nobody listens. */
export const DocumentBusyContext = createContext<(busy: boolean) => void>(() => undefined);

/** Tells the chat that a document is being sent or read, so it stops taking messages. */
export function useReportDocumentBusy(busy: boolean): void {
  const report = useContext(DocumentBusyContext);
  useEffect(() => {
    report(busy);
    return () => report(false);
  }, [busy, report]);
}
```

Em `message-field.tsx`:

```tsx
  /** Why no message can be written now. Blocks the field and the paperclip, and keeps what was typed. */
  waiting?: string | null;
```

```tsx
export function MessageField({ onSend, disabled = false, waiting = null, onAnexar, attachmentAberto = false }: Props) {
  const [text, setText] = useState('');
  const blocked = disabled || waiting !== null;
```

- em `send`: `if (clean === '' || blocked) return;`
- no clipe: `disabled={waiting !== null}` e `disabled:opacity-50` na classe;
- no `input`: `disabled={waiting !== null}`, `placeholder={waiting ?? 'Ex.: mercado 84,90'}` e `disabled:opacity-60` na classe;
- no botão Enviar: `disabled={blocked || text.trim() === ''}`.

Em `chat-client.tsx`, importar `DocumentBusyContext` de `'../documents/document-busy'`, criar o estado `const [documentBusy, setDocumentBusy] = useState(false);` e trocar o painel e o campo:

```tsx
        {attachment !== undefined && (
          // Hidden, not unmounted: closing the panel must not lose a review.
          <div hidden={!attachmentAberto} className="max-h-[60dvh] overflow-y-auto border-t border-line bg-mist px-5 py-4">
            <DocumentBusyContext value={setDocumentBusy}>{attachment}</DocumentBusyContext>
          </div>
        )}
        <MessageField
          onSend={(t) => void onSend(t)} disabled={thinking} waiting={documentBusy ? 'Lendo o documento…' : null}
          {...(attachment !== undefined ? { onAnexar: () => setAttachmentAberto((a) => !a), attachmentAberto } : {})}
        />
```

- [ ] **Step 4: Rodar e ver passar**

Run: `pnpm exec vitest run --project @dape/web apps/web/test/components && pnpm typecheck && pnpm lint`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A apps/web && git commit -m "feat(web): block the chat field while a document is being read"
```

---

### Task 6: Envio na Conversa: conta que faltou e arquivo repetido

**Files:**
- Create: `apps/web/src/components/documents/payment-method-step.tsx`
- Modify: `apps/web/src/components/documents/file-selector.tsx`, `apps/web/src/components/documents/document-upload.tsx`
- Test: `apps/web/test/components/documents/payment-method-step.test.tsx`, `file-selector.test.tsx`, `document-upload.test.tsx`

**Interfaces:**
- Consumes: rotas das Tasks 1 a 3; `useReportDocumentBusy` (Task 5).
- Produces: `PaymentMethodStep({ batchId, paymentMethods, onAssign, send })`; props `onDuplicate?: (batchId: string) => void` e `onBusyChange?: (busy: boolean) => void` em `FileSelector`.

**DoD:** leitura sem conta pergunta antes da revisão; arquivo repetido abre a revisão; envio e leitura bloqueiam o chat; um segundo arquivo pode ser enviado sem recarregar a página; o mesmo arquivo pode ser escolhido duas vezes seguidas.

- [ ] **Step 1: Escrever os testes que falham**

`payment-method-step.test.tsx`:

```tsx
// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
vi.mock('next/link', () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));
import { PaymentMethodStep } from '@/components/documents/payment-method-step';
import { fakeSend } from '../first-run/support';

const paymentMethods = [{ id: 'c1', name: 'Conta Itaú', type: 'account' as const }, { id: 'k1', name: 'Visa', type: 'card' as const }];

describe('PaymentMethodStep', () => {
  it('assigns the chosen account or card and hands over the lines', async () => {
    const { send, calls } = fakeSend({ status: 200, body: { items: [] } });
    const onAssign = vi.fn();
    render(<PaymentMethodStep batchId="b1" paymentMethods={paymentMethods} onAssign={onAssign} send={send} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Visa' }));
    expect(calls()).toEqual([{ url: '/api/batches/b1/payment-method', body: { payment_method_id: 'k1' } }]);
    expect(onAssign).toHaveBeenCalledWith([]);
  });

  it('shows the error and lets the person try again', async () => {
    const { send } = fakeSend({ status: 500, body: {} });
    const onAssign = vi.fn();
    render(<PaymentMethodStep batchId="b1" paymentMethods={paymentMethods} onAssign={onAssign} send={send} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Conta Itaú' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não deu para usar essa conta agora.');
    expect(screen.getByRole('button', { name: 'Conta Itaú' })).toBeEnabled();
    expect(onAssign).not.toHaveBeenCalled();
  });

  it('with nothing registered, points to Contas', () => {
    render(<PaymentMethodStep batchId="b1" paymentMethods={[]} onAssign={vi.fn()} send={fakeSend().send} />);
    expect(screen.getByRole('link', { name: 'Cadastrar em Contas' })).toHaveAttribute('href', '/accounts');
  });
});
```

Em `file-selector.test.tsx`:

```tsx
  it('a repeated file with a batch to reopen goes to onDuplicate; without a listener, points to the chat', async () => {
    const send = vi.fn(async () => json(200, { duplicate: true, document_id: 'd1', batch_id: 'b1', message: 'Este arquivo já foi enviado.' }));
    const photo = () => file(new Uint8Array([0xff, 0xd8, 0xff, 0]), 'foto.jpg', 'image/jpeg');
    const onDuplicate = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(<FileSelector send={send} onDuplicate={onDuplicate} needsPassword={async () => false} />);
    await user.upload(screen.getByLabelText('Escolha uma foto ou um PDF'), photo());
    await waitFor(() => expect(onDuplicate).toHaveBeenCalledWith('b1'));
    expect(screen.queryByText('Este arquivo já foi enviado.')).toBeNull();
    rerender(<FileSelector send={send} needsPassword={async () => false} />);
    await user.upload(screen.getByLabelText('Escolha uma foto ou um PDF'), photo());
    expect(await screen.findByText(/envie de novo pela Conversa/)).toBeInTheDocument();
  });

  it('reports the upload as busy and clears the input, so the same file can be chosen again', async () => {
    const onBusyChange = vi.fn();
    const user = userEvent.setup();
    render(<FileSelector send={vi.fn(async () => json(201, { document_id: 'd1' }))} onBusyChange={onBusyChange} needsPassword={async () => false} />);
    const input = screen.getByLabelText<HTMLInputElement>('Escolha uma foto ou um PDF');
    await user.upload(input, file(new Uint8Array([0xff, 0xd8, 0xff, 0]), 'foto.jpg', 'image/jpeg'));
    await screen.findByText('Recebi o arquivo.');
    expect(onBusyChange.mock.calls).toEqual([[true], [false]]);
    expect(input.files).toHaveLength(0);
  });
```

Em `document-upload.test.tsx`, importar `DocumentBusyContext` e acrescentar:

```tsx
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
    const send = router(json(200, { type: 'failure', reason: 'timeout', text: 'A resposta demorou demais.' }));
    const user = userEvent.setup();
    render(<DocumentBusyContext value={report}><DocumentSubmission paymentMethods={paymentMethods} send={send} /></DocumentBusyContext>);
    await choose(user);
    await screen.findByRole('button', { name: 'Ler o documento' });
    expect(report).toHaveBeenCalledWith(true);
    expect(report).toHaveBeenLastCalledWith(false);
    report.mockClear();
    await user.click(screen.getByRole('button', { name: 'Ler o documento' }));
    await screen.findByText('A resposta demorou demais.');
    expect(report).toHaveBeenCalledWith(true);
    expect(report).toHaveBeenLastCalledWith(false);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `pnpm exec vitest run --project @dape/web apps/web/test/components/documents`
Expected: FAIL, `payment-method-step` não existe.

- [ ] **Step 3: Implementar**

`payment-method-step.tsx`:

```tsx
'use client';

import Link from 'next/link';
import { useState } from 'react';
import { requestJson } from '../../client/request-json';
import type { PaymentMethodOption } from '../accounts/transaction-form';
import { BUTTON_CONTORNO, CARD, TITLE_SECAO } from '../styles';
import type { ItemReview } from './batch-review';

interface Props {
  batchId: string;
  paymentMethods: PaymentMethodOption[];
  onAssign: (items: ItemReview[]) => void;
  send: typeof fetch;
}

/** The document was read without an account or card: asks before the review, because no line can be recorded without one. */
export function PaymentMethodStep({ batchId, paymentMethods, onAssign, send }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function assign(paymentMethodId: string) {
    setBusy(true);
    setError(null);
    const r = await requestJson<{ items: ItemReview[] }>(send, `/api/batches/${batchId}/payment-method`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ payment_method_id: paymentMethodId }),
    });
    setBusy(false);
    if (r.ok && r.body.items) onAssign(r.body.items);
    else setError(r.body.error?.message ?? 'Não deu para usar essa conta agora.');
  }

  return (
    <section aria-labelledby="title-payment-method" className={CARD}>
      <h2 id="title-payment-method" className={TITLE_SECAO}>De qual conta ou cartão é o documento?</h2>
      {paymentMethods.map((m) => <button key={m.id} type="button" className={BUTTON_CONTORNO} disabled={busy} onClick={() => void assign(m.id)}>{m.name}</button>)}
      {paymentMethods.length === 0 && (
        <>
          <p className="m-0">Você ainda não tem conta nem cartão aqui. Depois de cadastrar, envie o mesmo arquivo de novo: os lançamentos lidos ficam guardados por 7 dias.</p>
          <Link href="/accounts" className={BUTTON_CONTORNO}>Cadastrar em Contas</Link>
        </>
      )}
      {error !== null && <p role="alert" className="m-0">{error}</p>}
    </section>
  );
}
```

Em `file-selector.tsx`, novas props e as duas funções:

```tsx
  /** The file was sent before and its review can be opened again. Without a listener, the message points to the chat. */
  onDuplicate?: (batchId: string) => void;
  onBusyChange?: (busy: boolean) => void;
```

```tsx
  function changeBusy(value: boolean) {
    setBusy(value);
    onBusyChange?.(value);
  }

  async function upload(bytes: Uint8Array, name: string) {
    changeBusy(true);
    setMessage(null);
    const body = new FormData();
    body.append('file', new File([bytes as BlobPart], name));
    const r = await requestJson<{ document_id: string; duplicate: boolean; batch_id: string | null; message: string }>(send, '/api/documents', { method: 'POST', body: body });
    const json = r.body;
    changeBusy(false);
    if (r.status === 201 && json.document_id) {
      setMessage('Recebi o arquivo.');
      onSend?.(json.document_id);
    } else if (r.status === 200 && json.duplicate) {
      if (!json.batch_id) setMessage(json.message ?? 'Este arquivo já foi enviado.');
      else if (onDuplicate) onDuplicate(json.batch_id);
      else setMessage('Você já enviou este arquivo. Para rever os lançamentos, envie de novo pela Conversa.');
    } else setMessage(json.error?.message ?? 'Não deu para enviar agora.');
  }

  async function choose(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    const bytes = new Uint8Array(await file.arrayBuffer());
    input.value = ''; // the same file can be chosen again
    if (isPdf(bytes) && (await needsPassword(bytes))) setLocked({ bytes, name: file.name });
    else await upload(bytes, file.name);
  }
```

`document-upload.tsx`:

```tsx
'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { requestJson } from '../../client/request-json';
import { TransactionForm } from '../accounts/transaction-form';
import type { PaymentMethodOption } from '../accounts/transaction-form';
import { Button } from '../button';
import { FIELD, LABEL } from '../styles';
import { BatchReview } from './batch-review';
import type { BatchForReview, ItemReview } from './batch-review';
import { useReportDocumentBusy } from './document-busy';
import { FileSelector } from './file-selector';
import { PaymentMethodStep } from './payment-method-step';

type Response = ({ type: 'batch' } & BatchForReview) | { type: 'failure'; text: string } | { type: 'not_found' } | { error: { message: string } };

const SENT_BEFORE = 'Você já enviou este arquivo. Estes são os lançamentos que eu li.';
const needsPaymentMethod = (items: ItemReview[]): boolean => items.some((i) => i.missing.some((m) => m.field === 'paymentMethod'));

/** Photo or PDF → upload → AI reading → payment method, if it is missing → batch review. AI failure opens the manual form. */
export function DocumentSubmission({ paymentMethods, send = (...a) => fetch(...a) }: { paymentMethods: PaymentMethodOption[]; send?: typeof fetch }) {
  const router = useRouter();
  const [paymentMethodId, setPaymentMethodId] = useState('');
  const [documentId, setDocumentId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [reading, setReading] = useState(false);
  const [batch, setBatch] = useState<BatchForReview | null>(null);
  const [askMethod, setAskMethod] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  useReportDocumentBusy(uploading || reading);

  function startOver(nextDocumentId: string | null) {
    setDocumentId(nextDocumentId);
    setBatch(null);
    setFailure(null);
  }

  function review(next: BatchForReview) {
    setAskMethod(needsPaymentMethod(next.items));
    setBatch(next);
  }

  async function read(id: string) {
    setReading(true);
    setFailure(null);
    const r = await requestJson(send, `/api/documents/${id}/process`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ payment_method_id: paymentMethodId === '' ? null : paymentMethodId }) });
    const json = r.body as Response;
    setReading(false);
    if ('error' in json) setFailure(json.error.message);
    else if (json.type === 'batch') review(json);
    else if (json.type === 'failure') setFailure(json.text);
    else setFailure('Não encontrei esse arquivo.');
  }

  async function reopen(batchId: string) {
    startOver(null);
    setReading(true);
    const r = await requestJson<{ items: ItemReview[] }>(send, `/api/batches/${batchId}/reopen`, { method: 'POST' });
    setReading(false);
    if (r.ok && r.body.items) review({ batchId, items: r.body.items, warnings: [SENT_BEFORE] });
    else setFailure(r.body.error?.message ?? 'Não deu para abrir os lançamentos agora.');
  }

  return (
    <div className="flex flex-col gap-3">
      <label htmlFor="document-payment-method" className={LABEL}>De qual conta ou cartão é o documento?</label>
      <select id="document-payment-method" className={FIELD} value={paymentMethodId} onChange={(e) => setPaymentMethodId(e.target.value)}>
        <option value="">Não sei (eu pergunto depois)</option>
        {paymentMethods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
      </select>
      <FileSelector send={send} onSend={startOver} onDuplicate={(id) => void reopen(id)} onBusyChange={setUploading} />
      {documentId !== null && batch === null && !reading && <Button type="button" className="h-12" onClick={() => void read(documentId)}>Ler o documento</Button>}
      {reading && <p role="status" className="text-muted">Lendo o documento…</p>}
      {failure !== null && (
        <section aria-label="Lançar manualmente" className="flex flex-col gap-2 rounded-2xl bg-white p-4">
          <p role="alert">{failure}</p>
          <TransactionForm paymentMethods={paymentMethods} onChange={() => router.refresh()} />
        </section>
      )}
      {batch !== null && askMethod && (
        <PaymentMethodStep
          batchId={batch.batchId} paymentMethods={paymentMethods} send={send}
          onAssign={(items) => {
            setBatch({ ...batch, items });
            setAskMethod(false);
          }}
        />
      )}
      {batch !== null && !askMethod && <BatchReview key={batch.batchId} batch={batch} send={send} onDecide={() => router.refresh()} />}
    </div>
  );
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `pnpm exec vitest run --project @dape/web apps/web/test/components && pnpm typecheck && pnpm lint`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A apps/web && git commit -m "feat(web): ask for the missing account and reopen a file sent before"
```

---

### Task 7: E2E, registro e verificação final

**Files:**
- Create: `apps/web/e2e/document-review.spec.ts`
- Modify: `apps/web/playwright.config.ts`, `docs/glossary.md`, `PLAN_PROGRESS.md`

**Interfaces:**
- Consumes: tudo das tarefas anteriores.

**DoD:** o e2e percorre reenvio, descarte, desfazer e anotar no navegador, sem IA; todas as verificações passam; o registro está atualizado.

- [ ] **Step 1: Dar ao servidor de e2e uma chave pública falsa.** As rotas de documentos montam o cliente de Storage; o teste não chega a chamá-lo. Em `playwright.config.ts`, dentro de `webServer.env`:

```ts
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'chave-publica-de-teste',
```

- [ ] **Step 2: Escrever o e2e**

```ts
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { db, signInAsNewUser } from './support';

const USER = 'e2e00000-0000-4000-8000-0000000000d1';
const ACCOUNT = 'e2e00000-0000-4000-8000-0000000d1c01';
const DOCUMENT = 'e2e00000-0000-4000-8000-0000000d1d01';
const BATCH = 'e2e00000-0000-4000-8000-0000000d1e01';
const FILE = resolve(import.meta.dirname, '../test/fixtures/synthetic/statement-without-password.pdf');

test.use({ viewport: { width: 390, height: 844 } });

test.beforeAll(async () => {
  const sha256 = createHash('sha256').update(readFileSync(FILE)).digest('hex');
  const sql = db();
  await sql`insert into auth.users (id, email) values (${USER}, 'revisao@test.dev') on conflict do nothing`;
  await sql`insert into app.accounts (id, user_id, name, type) values (${ACCOUNT}, ${USER}, 'Conta corrente', 'checking')`;
  await sql`insert into app.consents (user_id, terms_version) values (${USER}, 'v1')`;
  await sql`insert into app.documents (id, user_id, path, mime, bytes, sha256, status, delete_at)
    values (${DOCUMENT}, ${USER}, ${`${USER}/${DOCUMENT}`}, 'application/pdf', 10, ${sha256}, 'processed', now() + interval '7 days')`;
  await sql`insert into app.batches (id, user_id, document_id, source) values (${BATCH}, ${USER}, ${DOCUMENT}, 'pdf')`;
  for (const [description, amount] of [['Mercado', 5000], ['Posto', 7000]] as const) {
    const data = {
      type: 'expense', amount, totalAmount: amount, description, date: '2027-01-04', paymentMethodId: null, paymentMethodType: null, destinationId: null,
      installments: 1, interestPpm: null, category: null, reversedId: null, linkId: null, linkType: null, nicknameCounterpart: null, source: 'pdf',
      kind: 'transaction', transactionProposalId: null, documentInstallment: null, statementMonth: null,
    };
    await sql`insert into app.proposals (user_id, batch_id, data, missing_fields) values (${USER}, ${BATCH}, ${sql.json(data)}, ${['paymentMethod']})`;
  }
  await sql.end();
});

test('a file sent before opens its review; discarding everything can be undone', async ({ page, context }) => {
  await signInAsNewUser(context, USER);
  await page.goto('/chat');
  await page.getByRole('button', { name: 'Enviar foto ou PDF' }).click();
  await page.getByLabel('Escolha uma foto ou um PDF').setInputFiles(FILE);
  await page.getByRole('button', { name: 'Conta corrente' }).click();
  await expect(page.getByRole('button', { name: 'Anotar 2 lançamentos' })).toBeEnabled();

  await page.getByRole('button', { name: 'Descartar todos' }).click();
  await expect(page.getByText('Nenhum lançamento foi anotado.')).toBeVisible();
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await page.screenshot({ path: 'test-results/document-review.png' });
  await page.getByRole('button', { name: 'Anotar 2 lançamentos' }).click();
  await expect(page.getByText('2 lançamento(s) anotado(s) e 0 descartado(s).')).toBeVisible();
  await expect(page.getByLabel('Mensagem')).toBeEnabled();

  const sql = db();
  const stored = await sql`select amount_cents::int as v from app.transactions where user_id = ${USER} order by 1`;
  await sql.end();
  expect(stored.map((t) => t['v'])).toEqual([5000, 7000]);
});
```

- [ ] **Step 3: Rodar o e2e**

Run: `cd apps/web && pnpm run build && pnpm run e2e; cd ../..`
Expected: PASS em todos os arquivos. Abrir `apps/web/test-results/document-review.png` e conferir que "Descartar todos" está separado do botão principal.

- [ ] **Step 4: Registrar.** Em `docs/glossary.md`, na lista de rotas, trocar `` `/api/batches/[id]/decide` `` por `` `/api/batches/[id]/{decide,reopen,payment-method,paid}` `` e, em "Names invented outside the original glossary", acrescentar:

```markdown
- `reopen` (reabrir): a discarded or unfinished document batch goes back to review (`/api/batches/[id]/reopen`, `use-cases/documents/reopen-batch.ts`).
```

Em `PLAN_PROGRESS.md`, acrescentar a seção "Envio de PDF na Conversa (branch `feat/document-review-safety`)" com status, DoD verificado, arquivos e testes, e estas decisões: reabrir só sem confirmação e em até 7 dias; arquivo mantém o prazo de exclusão; rotas cobertas por e2e; `batches-repository-sql.ts` coberto por integração.

- [ ] **Step 5: Verificação completa, uma vez**

Run: `pnpm lint && pnpm typecheck && pnpm test && pnpm test:int && pnpm test:db`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add -A && git commit -m "test(web): cover reopening a document review end to end"
```

## Depois do merge

- Os PRs 59, 62 e 64 mudam `start-upload.ts`, `chat-client.tsx`, `file-selector.tsx` e `document-upload.tsx`: ao retomá-los, resolver os conflitos. O PR 64 deve tratar `batch_id` em `multi-import.tsx`.
- Não verificável aqui: leitura de um PDF real pela IA.
