# Redesign stage 3: the Spending screen (Gastos)

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans, task by task, TDD on every step.

**Goal:** "Gastos" says what weighs in the open statement: spending by category against the ceilings the user chose, other people's purchases apart, and every transaction, to search, correct or undo.

**Architecture:** the core lists and sums (`openSpending`, `accountSpendingLines`, `categoryTotals`, `statementBreakdown`). `get-spending.ts` turns the snapshot and the ceilings into a view model. `components/spending/*` only words and draws it.

**Spec:** `docs/redesign/brief.md` (screen 3), `docs/redesign/screens/03-spending.png`, decisions 3, 5, 6, 7 and 8 of the stage 0 plan.

## Global constraints

- Third parties never enter a category. What is not classified has its own line; the app never guesses a category.
- Amount and date of a transaction are immutable: correcting is undoing and recording another, in one DB transaction. Only the category changes in place.
- Red only above a ceiling, always with an icon and words. Contrast ≥ 4.5:1, touch ≥ 44 px.
- `user_id` only from the session. No financial data in logs.

## Task 1: core

- `statement/open-spending.ts`: `openSpending(s, today, holidaysByYear)` → `{ statements, lines, advance }` of the open statement of every active card.
- `statement/account-spending.ts`: `accountSpendingLines(s, month)` → own and third-party purchases paid from an account (Pix, debit) in the calendar month, without bills and installment plans.
- `categoryTotals` and `statementBreakdown` accept lines without a card. `Receivable` carries the purchase it belongs to.

## Task 2: database (`0005_category_ceilings.sql`)

- `app.category_ceilings` (user, category, amount or null), RLS, no delete; `update (category)` on `app.transactions`.
- pgTAP: isolation entry and immutability; `schema.ts`; integration test of the repository, the export and the deletion.

## Task 3: server

- `src/categories.ts`: names of the 11 fixed categories, `resolveCategory` (free text → fixed id or the user's own category).
- `use-cases/spending/{get-spending,save-category-ceiling,change-category}.ts` and the routes `POST /api/category-ceilings`, `POST /api/transactions/[id]/category`.
- `manual-transaction-handler.ts`: `replaces_transaction_id` undoes the old transaction and records the new one, or neither; the user's own categories are accepted. An unchanged date and card keep the statement the purchase was on.
- An income linked to a receivable (`link_id`) stores `receivable_id`: what someone has paid back is the sum of those incomes.

## Task 4: screen

- `/spending` and the "Gastos" tab, between Agora and Conversa. "Ver o que está pesando" in Agora above the ceiling. Category field when recording an expense.

## Task 5: check

- Brief's data, screenshot at 390 px, compare with the PNG; every suite; superpowers review; production migration only with Jonatas's yes; merge.
