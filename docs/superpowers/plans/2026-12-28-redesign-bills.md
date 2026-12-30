# Redesign stage 5: the Bills screen (Contas)

> Regra do dia do fechamento substituída em 30/12/2026: a compra desse dia vai para a próxima fatura (ver `PLAN_PROGRESS.md`).

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans, task by task, TDD on every step.

**Goal:** "Contas" answers what is due and what ends: the month's unpaid items with "Já paguei", the paid ones folded, the installments with the relief of each month and, last, the debts with interest.

**Architecture:** the core lists what is payable in a month (`monthPayables`) and reads the installment plans (`installmentRelief`); `get-bills.ts` joins them; `pay-item.ts` records a payment through the same path as the manual form; `components/bills/*` words and draws.

**Spec:** `docs/redesign/brief.md` (screen 5), `docs/redesign/screens/05-bills.png`, decisions 9 and 11 of the stage 0 plan.

## Global constraints

- Nothing is paid without the user saying so, statements included. "Já paguei" opens a filled form (amount, day, account) and is undone in the paid list.
- The same months as the projection: a bill belongs to its reference month, a statement and an installment to the month they are due.
- Paying a statement is not a new expense. A payment dated up to the closing day does not settle it, so it is refused.
- The form says when the reported balance is taken as already having the payment.
- Whole cents, touch ≥ 44 px, 390 px without scrolling sideways, no red here.

## Task 1: core

- `occurrences/month-payables.ts`: `monthPayables(s, today, month)` → `{ referenceMonth, unpaid, unpaidTotal, paid, paidTotal }`. Kinds: `bill`, `statement`, `installment` (paid from the account, leaves by itself), `debt` (planned payment). Past months only list bills and statements.
- `occurrences/installment-relief.ts`: the month that frees the most, the plans that end right before it, and equal months joined into ranges.

## Task 2: server

- `use-cases/bills/get-bills.ts`: previous, current and next month, accounts with the day of their balance, installments and debts (interest of a month, when the planned payment ends it).
- `use-cases/bills/pay-item.ts` + `POST /api/bills/payments`: revalidates the item against the current list, keeps its reference month, refuses future days, warns about a similar transaction, idempotent.
- Agora and the first run stop using `get-accounts-payable.ts`, which is deleted.

## Task 3: screen

- `wording.ts`, `payable-row.tsx`, `payment-form.tsx`, `paid-list.tsx`, `other-month.tsx`, `installments-section.tsx`, `debts-section.tsx`, `register-section.tsx`, `bills-panel.tsx`; page `/accounts`.

## Task 4: check

- Brief's data at 390 px against the PNG; every suite; superpowers review; merge.
