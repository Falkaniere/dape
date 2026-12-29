# Etapa 9: Layout de computador Implementation Plan

> Executed inline (superpowers:test-driven-development), one branch and one PR: `feat/redesign-desktop`.

**Goal:** on a computer, tabs at the top and the Conversa beside Agora (PNG 12), and the projection with the large staircase and the 12 months in one table (PNG 13). The phone does not change.

**Architecture:** same pages, same numbers. Agora gets a side column with the same `ChatClient` of `/chat`, loaded by the server and mounted only on a wide screen, so the phone never has it twice. The staircase keeps one layout function, now with two frames (phone and wide).

## Global Constraints
- From 1024 px: tabs at the top and the Conversa beside. From 1280 px: Agora in two columns.
- Nothing recalculated in the browser. No amount is only in the drawing: the table has them all.
- Red only for a negative balance or above the ceiling, always with a sign or text. Touch ≥ 44 px.
- Screens without a PNG (Gastos, Contas, Seu dinheiro, Ajustes) keep their structure.

### Task 1: header and tabs
- [x] White bar that stays at the top, brand, tabs without Conversa, settings icon. In `/chat` and `/documents`, Agora is the current tab, because the Conversa lives beside it.

### Task 2: Agora with the Conversa beside
- [x] `loadConversation` shared by `/chat` and Agora; `isPhone` (request headers) skips it on phones; `WideOnly` mounts it.
- [x] `now-panel.tsx` in two columns; the pace warning goes to the second one; the ceiling opens by itself on a wide screen.

### Task 3: Projeção
- [x] `outlook-layout.ts` with frames; `outlook-chart.tsx` wide, with the amount on each step.
- [x] `outlook-wide-table.tsx`: months as columns, marked months highlighted, choosing a month shows what goes out.

### Task 4: checks
- [x] e2e at 1440×900 for both screens, no sideways scroll at 1024; screenshots against 12 and 13; phone e2e unchanged.
