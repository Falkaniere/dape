# Etapa 7: Conferir documento e Seu dinheiro Implementation Plan

> Executed inline (superpowers:test-driven-development), one branch and one PR: `feat/redesign-documents`.

**Goal:** what the bank says and what the app recorded are compared on one screen (PNG 08); what does not match is kept as a pending discrepancy, never adjusted. "Seu dinheiro" (PNG 09) replaces the Reserva screen.

**Architecture:** one pure function in `packages/core` compares the checked lines with the document total; the screen uses it while the user checks lines and the server uses it again when deciding (the amount kept never comes from the browser). A spreadsheet is read by code, not by the AI, into the same `Extraction` the AI produces, so everything after it is shared.

## Global Constraints
- The document is the truth. Never change a line to make the sum match. Difference = total − (checked lines + lines already recorded + balance carried from the previous statement).
- Nothing is recorded or marked as solved without a tap. `user_id` from the session. Integer cents.
- Decision 12: difference and duplicates in plum, with icon and text. Red stays for "acima do teto" and negative balance.
- Never commit a real statement. Fixtures are synthetic.

### Task 1: migration `0006_discrepancies.sql` (not applied to production without the user's yes)
Table `discrepancies` (batch, card, month, amount ≠ 0, status `pending`/`resolved`); `batches` gains `document_total_cents`, `carried_cents`, `warnings`; source `spreadsheet` in `batches` and `transaction_source`.
- [x] pgTAP: isolation, immutability of the amount, one per batch. Schema mirror, export, account deletion.

### Task 2: core `documents/check-document.ts` and `documents/repeated-lines.ts`
`checkDocument({ total, carried, lines })` → `{ checkedSum, recordedSum, difference }`; `repeatedLines(lines)` → indexes of a line equal to an earlier one (same day, amount, description and installment).
- [x] Brief: 4.338,20 against 4.385,20 → 47,00. Credits subtract. A line already recorded counts as recorded, not as difference. Without a total there is no difference.

### Task 3: server
- [x] The batch keeps total, carried balance and warnings; the review can be resumed with them (`get-review.ts`, page `/documents/[id]`).
- [x] Deciding with a difference stores the discrepancy in the same transaction; repeating the decision does not store another.
- [x] A payment of the previous statement only counts when the balance it paid is printed too.
- [x] `POST /api/discrepancies/:id` `{ status }` solves and undoes.

### Task 4: spreadsheet (`.csv`, `.xlsx`)
- [x] `ai/extraction` is not used: `spreadsheet/{read-csv,read-xlsx,spreadsheet-extraction}.ts`. Header recognized by name; without date, description and amount columns it says so. No AI, no cost, no consent needed.
- [x] On a card, positive is a purchase; on an account, negative is spending. So the account or card must be chosen first.

### Task 5: screens
- [x] `/documents/[id]`: header with back, title, 5 lines + the others, sum, total, difference, "Deixar pendente" / "Conferir agora".
- [x] Gastos: pending discrepancies until solved, with undo.
- [x] `/money`: balance, how the month ends, accounts, reserve card; lowering the reserve asks first. `/reserve` redirects.
