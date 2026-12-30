# Unpaid and partly paid statements: Implementation Plan

**Goal:** an unpaid card statement stays in the projection until it is paid, and a partial payment leaves the rest owed.

**Architecture:** one rule in `packages/core` (`statement-departures` and `unpaid-statements`) that every screen already uses. No migration: `app.statements.reported_total_cents` exists and is updatable by its owner.

## Global Constraints
- Nothing is paid without the user's confirmation; entries are never adjusted to close a sum.
- No interest is calculated on what is overdue, and the screen says so.
- Everything the projection counts can be answered on a screen.
- Money in integer cents; UI in pt-BR; core stays pure.

## Task 1: a statement of a month that is over still leaves the cash
- [ ] `overdueStatements`: due up to the reported balance, from the month of the account's FIRST reported balance on. Older ones are history from before the app: nobody could have answered.
- [ ] `leavingMonth(dueAt, today)`: the month it is due or, when that is over, the current one. Used by `project`, `balanceOutlook`, `statementOutlook`, `dueDateBalance` and `monthPayables`.
- [ ] A payment of a late statement is listed in the month it was paid.
- [ ] `getMonthSettlement` asks about the late ones too, with the full date; `getNow` shows the oldest as the next thing to pay.

## Task 2: a partial payment leaves the rest owed
- [ ] `StatementDeparture.owed`; `paid` is only filled when the payments cover what the bank charged (`min(total, reportedTotal)`).
- [ ] `payItem` accepts `settles`: the user says that the bank charged only that. It stores the sum paid as `reported_total_cents`; the entries do not change.
- [ ] `POST /api/bills/settlements`: closes what is left of a partly paid statement without another payment (the bank moved it to the next one), and undoes it.
- [ ] Undoing a payment forgets the reported total of that statement.
- [ ] Payment form: "Paguei só uma parte" or "Quitei"; the row shows how much was already paid.

## Task 3: checks
- [ ] Unit, integration, e2e, `PLAN_PROGRESS.md`, glossary; superpowers review.
