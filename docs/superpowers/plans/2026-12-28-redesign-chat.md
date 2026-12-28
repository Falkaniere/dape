# Etapa 6: Conversa Implementation Plan

> Executed inline (superpowers:test-driven-development), one branch and one PR: `feat/redesign-chat`.

**Goal:** the chat shows the same numbers as Agora and Projeção: the review card says which statement a purchase enters and how much still fits, and "dá para comprar?" compares ways of buying.

**Architecture:** two new pure functions in `packages/core` (`previewExpense`, `comparePurchase`), both built on `applySimulatedPurchase` + the current outlook. The AI tools only turn their results into sentences; the screen draws the table from the data, never from the AI text. The old projection (daily amount, surplus to debts) leaves the server.

## Global Constraints
- AI reads and explains, code calculates. Nothing is recorded without a tap. Integer cents. "Hoje" is a parameter.
- Third parties count in the statement and never in the categories. Installments never count in the categories.
- Red only for "acima do teto" and negative balance, always with an icon or words. Touch ≥ 44 px, contrast ≥ 4.5:1.
- Estimates are always marked. Ties are shown as ties.

### Task 1: core `statement/expense-preview.ts`
`previewExpense(s, today, estimates, ceilings, expense, holidays)` → `{ dueAt, installment, leftBefore, left, overCeiling[] }`.
- [x] Brief: groceries of R$ 84,90 → due 05/02, R$ 238,10 left, Mercado R$ 164,90 above.
- [x] Installments: only the first one weighs on the open statement and none on the category. Third party: weighs on the statement, not on the category.
- [x] A purchase in another statement leaves `left` unchanged. Without data for the ceiling, `left` is null.
- [x] The preview equals what the statement says after recording (property test).

### Task 2: core `projection/compare-purchase.ts`
`comparePurchase(s, today, estimates, purchase)` → options `without`, `installments`, `now`, `later`, each with the tied worst months, turns, whether a negative month gets worse and the month the first payment leaves.
- [x] Brief: 10x → April and May, −1.858, back in August; in full → April, −3.118, back in August; September → no negative month gets worse, October ends with 2.762.
- [x] Without a date from the user, `later` is the first month in which the purchase makes no month negative nor a negative one worse; `none` when there is none; `not_needed` when buying now already does that.

### Task 3: tools and prompt
- [x] `simulate_purchase` returns the comparison; the only card is used when the user names none; without a number of installments, 10x is an example of the app and is said to be so.
- [x] `query_map` becomes `query_numbers`: `left_to_spend`, `outlook`, `month`, `spending`, `bills`, with the sentences of the screens.
- [x] The verifier also refuses a month name without a source.
- [x] System prompt: vocabulary, bad news without softening, fact × estimate, no yes/no to "can I buy".

### Task 4: screens (PNGs 06 and 07)
- [x] Header with back and "Cabem R$ X"; card with rows, "Depois disso, cabem"; comparison table; "Simular em 5x" and "Outro valor".

### Task 5: remove the old projection
- [x] `/api/map`, `/api/map/preferences`, `get-map`, `map-handler`, `save-map-preferences`, preferences repository, `dailySpendingForDate`, `simulatePurchase`, `projectionSummary`, `simulationSummary`. `/api/map/settlement` stays.
