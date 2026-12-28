# Redesign stage 4: the Outlook screen (Projeção)

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans, task by task, TDD on every step.

**Goal:** "Projeção" answers when the money runs out and when it is back: a staircase of 12 month-end balances, the table behind it and what makes up each month's outflows, all within 390 px.

**Architecture:** the numbers already exist in the core (`paceEstimates`, `statementOutlook`, `balanceOutlook`, `outlookMarks`). `get-outlook.ts` picks and joins them, without wording. `outlook-layout.ts` turns balances into coordinates, without React. `components/outlook/*` words and draws.

**Spec:** `docs/redesign/brief.md` (screen 4), `docs/redesign/screens/04-outlook.png`, decisions 2, 8 and 13 of the stage 0 plan.

## Global constraints

- Running balance, never isolated months. Runs out, lowest and recovers are always in sight.
- The estimate is always named as one; without history the screen says what is missing from it.
- Promised money and the reserve stay out. Red only for a negative balance, always with the minus sign. Touch ≥ 44 px (arrows and table rows; the steps of the drawing are a shortcut).
- The 12 months fit in 390 px without scrolling sideways, cents included.

## Task 1: server

- `getOutlook(s, today)` → `{ type: 'incomplete', questions }` or the 12 steps, the marks, the scenario that stops at the ceiling (null when it changes nothing), what the estimate is based on and the reserve.
- Without a card the balance is still projected. Without income or a balance there is no projection.

## Task 2: screen

- `outlook-layout.ts`: heights, places of the marks (never one over the other, never over the terrain).
- `outlook-chart.tsx`, `month-stepper.tsx`, `outlook-table.tsx`, `month-outflows.tsx`, `wording.ts`, `outlook-panel.tsx`; page `/outlook`.

## Task 3: the old Map leaves

- `/map` redirects to `/outlook` (installed shortcuts keep working); `components/map/*` is deleted. The chat still reads the old projection until stage 6.

## Task 4: check

- Brief's data at 390 px against the PNG; every suite; superpowers review; merge.
