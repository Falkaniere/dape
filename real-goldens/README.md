# real-goldens/ (fora do git)

Esta pasta guarda os **goldens com meses reais** do autor. **Tudo aqui, exceto este README, é ignorado pelo git** (`.gitignore`): nunca commite dados financeiros reais.

## Formato

Cada arquivo `*.json` segue o mesmo formato dos goldens sintéticos em `packages/core/test/golden/synthetic/` (esquema Zod em `packages/core/test/golden/format.ts`):

```json
{ "description": "...", "hoje": "YYYY-MM-DD",
  "parameters": { "dailySpending": 0, "surplusStrategy": "avalanche" },
  "snapshot": { "accounts": [], "reportedBalances": [], "cards": [], "statements": [], "transactions": [],
                "installments": [], "bills": [], "incomes": [], "receivables": [], "debts": [] },
  "expected": { "exitMonth": "YYYY-MM", "steps": [ { "referenceMonth": "YYYY-MM", "monthEndCash": 0,
                "monthEndPosition": 0, "explanation": "profile feita à mão" } ] } }
```

- Valores em **centavos inteiros**; datas `YYYY-MM-DD`; competências `YYYY-MM`.
- O runner compara **só os campos presentes** em `expected`.
- Os valores esperados vêm de **contas feitas à mão** (ou das faturas reais do banco), nunca de rodar o código.

## Como rodar

```
pnpm --filter @dape/core test golden
```

"Pronto": as faturas calculadas batem com as reais centavo a centavo; o caixa só diverge pelos gastos não lançados, que ficam listados.
