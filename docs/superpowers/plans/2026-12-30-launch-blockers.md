# Launch Blockers Implementation Plan

> **For agentic workers:** executed inline with superpowers:executing-plans and superpowers:test-driven-development. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the six problems the QA of 2026-12-30 found, so the app can be released to users.

**Architecture:** The proxy is the only place that renews the session. A pure rule in the core says which registered bill or income a transaction may be; the server refuses to record it until the user answers, and the three entry points (form, Conversa, documents) ask the same question. The other fixes add one fact to a view model and one sentence to a screen.

**Tech Stack:** Next.js 16, `@supabase/ssr` 0.12, Vitest, Testing Library, Playwright.

## Global Constraints

- No migration. Everything uses columns that already exist.
- Money is integer cents; `packages/core` stays pure; "today" is a parameter.
- Nothing is marked as paid or received without the user saying so: the app asks, it never links by itself.
- No transaction is changed to make a sum close.
- Code, tests and commits in English; what the user reads in PT-BR; new terms in `docs/glossary.md`.
- No token, cookie or financial data in logs.

## Problems and solutions

| # | Problem seen in the test | Solution | Task |
|---|---|---|---|
| 1 | The session ends (Supabase default: 1 h) and is never renewed; saving says only "Não deu para salvar agora." | The proxy renews it with the refresh token; if it cannot, the API says "Sua sessão terminou" | 1 |
| 2 | A registered salary plus the recorded or imported one counts twice and raises the ceiling | Ask "É a renda que você cadastrou?" before recording | 2, 3, 4, 5 |
| 3 | A registered bill recorded as a plain expense counts twice | Same question for bills | 2, 3, 4, 5 |
| 4 | Agora says "Dentro do teto" while the current month ends negative | Red notice with the month and the amount, and no green badge | 6 |
| 5 | An expense dated on the day of the reported balance does not move the balance, and nothing says why | Say it when recording and on the Conversa card | 7 |
| 6 | No way to sign out; after deleting the account the browser keeps the session | "Sair da conta" in Ajustes; deletion also clears the session. Withdrawing the AI consent is already in PR 84 and is NOT repeated here | 8 |

---

### Task 1: Renew the session

**Files:**
- Create: `apps/web/src/server/ports/session-refresher.ts`, `apps/web/src/server/adapters/session/supabase-session-refresher.ts`
- Modify: `apps/web/src/proxy.ts`
- Test: `apps/web/test/server/adapters/supabase-session-refresher.test.ts`, `apps/web/test/server/proxy.test.ts`

**Interfaces:**
```ts
export interface SessionCookie { name: string; value: string; options: Record<string, unknown> }
export interface SessionRefresh { cookies: SessionCookie[]; headers: Record<string, string> }
export interface SessionRefresher { refresh(cookies: Readonly<Record<string, string>>): Promise<SessionRefresh> }
createProxy(getVerifier: () => SessionVerifier, getRefresher: () => SessionRefresher)
```

- [ ] Failing tests: expired token + good refresh → page released, new cookie in the response AND in the request seen by the page; refused refresh → redirect or 401 carrying the cookie removal; valid token, `Authorization` header or no session cookie → no refresh call; refresher that throws → treated as no session and the cookie is kept; the 401 body is `{ error: { field: 'session', message: 'Sua sessão terminou. Entre de novo para continuar.' } }`.
- [ ] Implement: the adapter calls `createServerClient(url, key, { cookies: { getAll, setAll } }).auth.getSession()` and collects what `setAll` receives. The proxy calls it only when verification failed and there is a session cookie, applies the cookies to a copy of the request cookies, and verifies the new token before releasing.
- [ ] `pnpm vitest run test/server/proxy.test.ts test/server/adapters/supabase-session-refresher.test.ts` passes; commit `fix: renew the session instead of ending it`.

**DoD:** a session older than the token keeps working without a new code, and a session that really ended is named in the error.

### Task 2: Which registered bill or income a transaction may be (core)

**Files:** Create `packages/core/src/dedup/registry-matches.ts`; modify `packages/core/src/index.ts`, `packages/core/src/occurrences/incomes.ts` (optional `description`), `apps/web/src/server/adapters/db/snapshot-repository-drizzle.ts`. Test: `packages/core/test/dedup/registry-matches.test.ts`.

**Interfaces:**
```ts
export interface RegistryEntry { type: 'expense' | 'income'; amount: Cents; date: CivilDate; description: string }
export interface RegistryMatch { kind: 'bill' | 'income'; id: string; name: string | null; referenceMonth: ReferenceMonth; amount: Cents; dueAt: CivilDate }
export function registryMatches(s: Snapshot, entry: RegistryEntry, holidaysByYear?: HolidaysByYear): RegistryMatch[]
```

Rules: only occurrences not yet paid or received, of the month of the entry, the previous and the next; due in the same month or at most 10 days away. An expense matches a bill of the same amount, or one whose name is in the description (or the reverse) with an amount within 50%. An income matches a fixed or one-off income within 20%, or a variable one from 80% of its floor (a floor of 0 never matches). One occurrence per registry (the nearest). Order: same name, then nearest date, then nearest amount, then id. At most 3.

- [ ] Failing tests for every rule above, year turn included; implement; commit `feat: find the registered bill or income a transaction may be`.

**DoD:** the function is pure and an occurrence already paid is never offered.

### Task 3: Ask before recording (server)

**Files:** Create `apps/web/src/server/use-cases/proposals/registry-question.ts` (`registeredAs(d, snapshot): RegistryMatch[]`, `RegistryAnswer`, `registryAnswerSchema`). Modify `confirm-proposal.ts`, `record-manual-transaction.ts`, `manual-transaction-handler.ts`, `proposals-handler.ts`, `bills/pay-item.ts`. Tests: the one of each.

**Interfaces:**
```ts
export type RegistryAnswer = 'apart' | { id: string; referenceMonth: ReferenceMonth };
confirmProposal(..., { confirmAnyway, category?, linkMonth?, registry?: RegistryAnswer })
ConfirmationResult |= { type: 'registered'; matches: RegistryMatch[] }
// HTTP: body.registry = 'apart' | { id, reference_month }; 409 { error: { field: 'registered', message }, matches }
```

- [ ] Failing tests: salary not linked → `registered` and nothing inserted; answer with a match → `incomeId`/`billId` and its month, even when it is the next one; `apart` → recorded without link; answer that is no longer a match → asked again, or `unavailable` without any; already linked, third-party, installment and transfer → no question; duplicates are asked first.
- [ ] Implement; commit `fix: ask before counting a registered bill or income twice`.

**DoD:** the projection of a linked salary counts it once (integration test with the real database).

### Task 4: The question on the form and on the Conversa card

**Files:** Create `apps/web/src/components/registry-question.tsx`. Modify `components/accounts/transaction-form.tsx`, `components/chat/proposal-card.tsx`. Tests: the one of each.

- [ ] Failing tests: 409 with `matches` shows the question; "Sim" resends with `registry: { id, reference_month }`; "Não" resends with `registry: 'apart'`; an earlier "Lançar mesmo assim" is kept in the resend.
- [ ] Implement; commit `feat: ask about the registered bill or income where it is recorded`.

### Task 5: The question on each document line

**Files:** Modify `use-cases/documents/{batch-items,batch-view,get-review,pending-batch,assign-payment-method,reopen-batch,process-document,decide-batch,documents-handler}.ts`, `components/documents/{review-line,batch-review,review-wording}`. Tests: the one of each.

**Interfaces:** `ItemBatch.registered: RegistryMatch | null` (one occurrence is offered to one line only). Decision: `registryAnswers?: { proposalId: string; answer: RegistryAnswer }[]`; body `registry_answers: { proposal_id, registry }[]`.

- [ ] Failing tests: two equal salary lines do not both get the same occurrence; a checked line with an unanswered question is not sent and the screen says so; an answer that no longer fits brings the lines back; a page opened before this version records as before.
- [ ] Implement; commit `feat: ask about registered bills and incomes when reviewing a document`.

### Task 6: Agora warns when a month before the statement ends negative

**Files:** Create `apps/web/src/components/now/month-shortfall.tsx`. Modify `use-cases/get-now.ts` (`StatementHighlight.monthShortfall: NowMonthEnd | null`, the first month before the one of the statement that ends below zero), `components/now/{now-panel,within-ceiling}.tsx`. Tests: the one of each.

- [ ] Failing tests: balance 100, rent 800, statement due next month → notice "Janeiro termina em −R$ 700" and no "Dentro do teto"; a month that ends at zero or above → nothing new.
- [ ] Implement; commit `fix: say on Agora that the month ends below zero`.

### Task 7: Say when the balance does not move

**Files:** Create `apps/web/src/server/use-cases/proposals/balance-note.ts` (`balanceNote(d, snapshot, today): string | null`). Modify `create-proposal.ts`, `ai/proposal-card.ts`, `components/chat/proposal-card.tsx`. Tests: the one of each.

- [ ] Failing tests: account expense or income dated up to the balance day → "O saldo de Conta foi informado em 13/01/2027 e fica como está: o app entende que esse gasto já tinha saído. Se ainda não tinha, informe o saldo de novo em Seu dinheiro."; card purchase or later date → the usual effect.
- [ ] Implement; commit `fix: explain why an expense on the balance day does not move it`.

### Task 8: Sign out

**Files:** Create `apps/web/src/components/settings/sign-out.tsx`. Modify `client/{authenticator,supabase-authenticator}.ts` (`signOut(): Promise<void>`, this device only), `components/settings/delete-profile.tsx`, `app/(app)/settings/page.tsx`. Tests: the one of each; the page is covered by e2e.

- [ ] Failing tests: the button signs out and goes to `/sign-in`; it still leaves when the network fails; deleting the account signs out before leaving.
- [ ] Implement; commit `feat: sign out of the account`.

### Task 9: Verify and land

- [ ] e2e `apps/web/e2e/launch-blockers.spec.ts` with the scenarios that failed.
- [ ] `pnpm lint && pnpm typecheck && pnpm test`, `pnpm test:int`, `pnpm test:db`, build, `pnpm e2e`.
- [ ] Run the QA scripts again on a local copy.
- [ ] superpowers review of the branch, fix what blocks, `PLAN_PROGRESS.md`, glossary, squash merge into `main`, check the deploy.
