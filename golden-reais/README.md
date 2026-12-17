# golden-reais/ (fora do git)

Esta pasta guarda os **goldens com meses reais** do autor. **Tudo aqui, exceto este README, é ignorado pelo git** (`.gitignore`): nunca commite dados financeiros reais.

## Formato

Cada arquivo `*.json` segue o mesmo formato dos goldens sintéticos em `packages/core/test/golden/sinteticos/` (esquema Zod em `packages/core/test/golden/formato.ts`):

```json
{ "descricao": "...", "hoje": "YYYY-MM-DD",
  "parametros": { "gastoDiario": 0, "estrategiaSobra": "avalanche" },
  "snapshot": { "contas": [], "saldosInformados": [], "cartoes": [], "faturas": [], "lancamentos": [],
                "parcelas": [], "compromissos": [], "rendas": [], "aReceber": [], "dividas": [] },
  "esperado": { "mesSaida": "YYYY-MM", "degraus": [ { "competencia": "YYYY-MM", "caixaFimMes": 0,
                "posicaoFimMes": 0, "explicacao": "conta feita à mão" } ] } }
```

- Valores em **centavos inteiros**; datas `YYYY-MM-DD`; competências `YYYY-MM`.
- O runner compara **só os campos presentes** em `esperado`.
- Os valores esperados vêm de **contas feitas à mão** (ou das faturas reais do banco), nunca de rodar o código.

## Como rodar

```
pnpm --filter @dape/core test golden
```

"Pronto": as faturas calculadas batem com as reais centavo a centavo; o caixa só diverge pelos gastos não lançados, que ficam listados.
