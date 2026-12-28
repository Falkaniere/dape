# Redesign stage 2: navigation and the Now screen

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans, task by task, TDD on every step.

**Goal:** the app opens on "Agora", which says how much still fits in the open statement, using only numbers of the stage 1 engine.

**Architecture:** `packages/core` decides every number (`statementOutlook`, `unpaidStatements`). `get-now.ts` turns the snapshot into a view model without wording. `components/now/*` only words and draws it.

**Spec:** `docs/redesign/brief.md`, `docs/redesign/screens/01-now.png`, `02-now-above-ceiling.png`, `11-now-no-data.png`, and the decisions of the stage 0 plan (listed in `PLAN_PROGRESS.md`).

## Global constraints

- Third parties never enter the user's spending. Promised money never enters the projection. Estimates always say so.
- Red only for "above the ceiling" and a negative balance; color is never the only sign; contrast ≥ 4.5:1; touch ≥ 44 px.
- Words: fatura, fechamento, vencimento, teto da fatura, parcela, saldo, terceiros. Never posição, caixa, avalanche, competência.
- Integer cents, today from the server in America/Sao_Paulo, nothing paid without the user's confirmation.

## Task 1: a statement that is due and has no payment asks before it counts as paid

- Create `packages/core/src/statement/unpaid-statements.ts`: `unpaidStatements(s, holidaysByYear)` → `{ cardId, referenceMonth, statementId, closesAt, dueAt, accountId, owed }[]` of statements without a settling payment, `owed > 0`, paid from a cash account; `overdueStatements(s, today, holidaysByYear)` → those due in the current month up to the reported balance.
- `project`, `balanceOutlook`, `dueDateBalance`: an overdue statement still leaves the cash this month (same rule as the bills), until the user answers.
- `get-month-settlement.ts` / `settle-month.ts`: the closed statements of the month enter the existing question ("O que já passou pelo seu saldo?") and are recorded as `statement_payment` from the card's account.
- Tests: `unpaid-statements.test.ts`, `current-month.test.ts`, `balance-outlook.test.ts`, `due-date-balance.test.ts`, `get-month-settlement.test.ts`, `settle-month.test.ts`.

## Task 2: navigation

- `app-tabs.tsx`: Agora `/now`, Conversa `/chat`, Projeção `/map`, Contas `/accounts` (Gastos enters in stage 3, between Agora and Conversa). Reserve is reached from "Saldo hoje".
- `bottom-navigation.tsx`: white bar, underline on the current tab, Conversa as the raised plum circle. `app-header.tsx`: brand and the settings icon on mobile too.
- Entry points go to `/now`: sign-in, manifest, end of the first run, statement import.

## Task 3: view model

- `src/server/use-cases/get-now.ts`: `getNow(s, today)` → `{ type: 'statement' | 'missing' | 'incomplete', … }`, plus `balanceToday` and `nextDue` (nearest unpaid bill or closed statement).

## Task 4: the screen

- `src/app/(app)/now/page.tsx`, `src/components/now/*`: highlight, above the ceiling, bar with legend, ceiling detail, pace warning, dates, balance and next due, missing data, new expense.
- `src/components/money.ts`: `shortBrl` drops ",00" and never hides cents that exist.

## Task 5: check

- Seed the brief's data, screenshot at 390×844, compare with the three PNGs, run unit, integration, e2e, build, typecheck and lint. Review with superpowers, fix, merge.
