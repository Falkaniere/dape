# Etapa 8: Primeiro acesso com o passo do cartão Implementation Plan

> Executed inline (superpowers:test-driven-development), one branch and one PR: `feat/redesign-first-run`.

**Goal:** the first access asks income, card, bills and balance (PNG 10a) and ends in Agora with a short welcome (PNG 10b). Who does not use a card says so and Agora answers with how the month ends (decision 14).

**Architecture:** the wizard and `getFirstRun` stay; the `card` step takes the place of `debts`, and debts move into the bills step (decision 9: booklets and planned payments are fixed bills). "Não uso cartão" is a preference, not a financial record: an HttpOnly cookie tied to the user, so there is no migration. `getNow` receives the choice and answers with a new highlight, `month_end`.

## Global Constraints
- No number invented: without a balance there is no month end; an estimate inside it is declared.
- Red only for a negative balance, always with icon and text. Touch ≥ 44 px, contrast ≥ 4.5:1.
- `user_id` from the verified session: the cookie only counts for the user who made the choice.
- No "mapa" left in texts the user sees.

### Task 1: use cases
- [x] `steps.ts`: `incomes, card, bills, savings`; `isFirstRunStep`.
- [x] `get-first-run.ts`: `cards` (active only), accounts with `inCash`, resume at the first missing step, `asked` step from the URL, a debt without balance, rate or payment says what is missing and resumes in bills; `afterStatement`.
- [x] `choose-no-card.ts` + `POST /api/first-run/no-card`: 401 without a session, cookie otherwise; `declaredNoCard(cookie, claims)`.
- [x] `get-now.ts`: `month_end`, `usesCard`, estimate inside the month end; chat tool text.

### Task 2: first access screens
- [x] `step-progress.tsx` (bars and "Passo 2 de 4: renda, cartão, contas fixas e saldo"), `card-step.tsx`, `card-form.tsx`, `bills-step.tsx`, wizard header with a way back.
- [x] `/first-run/statement` goes back to the step and continues to the next one.

### Task 3: Agora
- [x] `month-end.tsx` (no card), `welcome.tsx` (`/now?welcome=1`), `missing-data.tsx` for who does not use a card.
- [x] Contas leads to the income step and to the debts, each with its link.

### Task 4: checks
- [x] e2e from the empty account to Agora with a card (typed) and without one; screenshots against 10a and 10b.
