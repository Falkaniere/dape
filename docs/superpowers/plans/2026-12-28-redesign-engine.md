# Redesenho, etapa 1: motor de cálculo

> Regra do dia do fechamento substituída em 30/12/2026: a compra desse dia vai para a próxima fatura (ver `PLAN_PROGRESS.md`).

> Segue o plano da Etapa 0, aprovado por Jonatas em 2026-12-28 (https://claude.ai/artifact/KMdQMPvF3ZpQ5EWyzX1FpR).

**Objetivo:** calcular, em `packages/core`, os itens 1 a 7 do redesenho. Funções novas ao lado das atuais: nas telas de hoje só muda a compra no dia do fechamento.

**Regras fixas:** centavos inteiros; arredondamento half-up só no fim; `packages/core` puro; "hoje" é parâmetro; a IA não calcula.

| Passo | Arquivo | Contrato | Pronto quando |
|---|---|---|---|
| 1 | `calendar/purchase-statement.ts` | `purchaseDate <= closesAt`; `statementDates` (datas conhecidas ou padrão) | compra no dia do fechamento, no dia seguinte, dia 31 em fevereiro, virada de ano, fechamento antecipado |
| 2 | `statement/statement-lines.ts` | cada cobrança com `kind`: `spending`, `installment` ou `third_party`; `calculatedStatements` soma estas linhas | terceiros e estornos separados; total igual ao de antes |
| 3 | `statement/statement-breakdown.ts`, `statement/category-totals.ts` | composição da fatura; gasto contra teto por categoria | terceiros fora das categorias; sem categoria em linha própria |
| 4 | `statement/open-statement.ts` | fatura aberta, ciclo e salário que paga | datas do exemplo |
| 5 | `money/median-of-ratios.ts`, `statement/spending-pace.ts` | mediana por dia dos últimos 3 ciclos completos | 0 a 3 ciclos; ciclo incompleto não entra |
| 6 | `projection/balance-outlook.ts`, `projection/outlook-marks.ts` | Entra, Sai, saldo, composição; acaba, fundo, volta | 12 meses do exemplo; dívida não é abatida com a sobra; dinheiro prometido fora |
| 7 | `statement/statement-outlook.ts` | teto, quanto cabe, por dia, cenário do teto, falta no vencimento | acima do teto; dois cartões; salário depois do vencimento |
| 8 | `occurrences/installment-plans.ts` | fim, quanto falta e alívio por mês | exemplo: 848 em junho, 280 em setembro, 5.352 no total |
| 9 | `test/reference/reference.test.ts` | dados do brief | todos os números do brief, com os gastos futuros do cartão dados como entrada |
| 10 | `snapshot-repository-drizzle.ts` | `category`, `counterpart` e `archived` chegam ao motor | teste de integração |
