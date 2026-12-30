# Clearer screens (approved on 2026-12-30)

The approved canvas answers the UI/UX critique of the redesign. One PR per group of screens.

## 1. Agora and Gastos (branch `feat/clearer-screens`)
- Agora, within: one card under the number (`pace-card.tsx`): verdict, "Você gasta" × "Para caber", month end. Without history, only what fits and a link to send a statement. The sum of the ceiling opens the second column on a computer.
- Agora, above: month end "Se parar hoje" × "No ritmo atual"; link to the Conversa with the question written (`/chat?ask=cover`, no amount in the address).
- Gastos: total left under the headline; neutral "abaixo do teto".
- DoD: unit tests per changed file, e2e of Agora, Gastos, desktop and tour green, no number outside the core.

## 2. Conferir fatura with "De outra pessoa"
## 3. Contas, Projeção and purchase answer
## 4. Reserva sheet and Conversa button on a computer
