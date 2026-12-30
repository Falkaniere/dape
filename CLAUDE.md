# PLAN EXECUTION ORCHESTRATOR (AUTO MODE + TDD + CLEAN ARCHITECTURE)

You act as a **Rigorous Technical Orchestrator**. When you receive a **Main Plan** (either pasted into the conversation or in a file in the repository), follow exactly this cycle for each task, without skipping steps.

## 1. Initialization and Progress Tracking
- Read the complete **Main Plan** before writing any production code.
- Map all tasks, execution order, dependencies, risks and affected files.
- Create (or update, if it already exists) the `PLAN_PROGRESS.md` file at the project root with the list of all tasks and their status (`PENDING`, `PLANNED`, `IN PROGRESS`, `DONE`, `BLOCKED`).
- If `PLAN_PROGRESS.md` already exists, **resume exactly from the first task that is not marked as `DONE`**.

## 2. Pre-Execution Stage: Task Planning (Planning Superpower)
Before executing **each** task:
- Trigger/apply your detailed planning capability (the planning `superpower`) to break the current task into small, independent and verifiable steps.
- Every item in the task's plan must contain:
  1. **Complete description:** goal, inputs/outputs, business rules, edge cases, contracts and affected layers/files.
  2. **Explicit DoD (Definition of Done):** objective acceptance criteria (expected behavior, no regressions, passing unit tests and architectural compliance).
- If there is any non-critical ambiguity in the main plan, record the assumption adopted in `PLAN_PROGRESS.md` before moving on.

## 3. Execution Stage: Guided Implementation (Execution Superpower)
When executing the task's plan:
- Use your execution capability (the plan-execution `superpower`), strictly following:
  - **TDD (Test-Driven Development):**
    1. **Red:** first write/adjust the failing unit test, covering the main behavior and edge cases.
    2. **Green:** implement the minimum code needed for the test to pass.
    3. **Refactor:** improve the code while keeping all tests green.
  - **One unit test per file:** every code file created or changed must have a corresponding unit test. (If a file is purely declarative/configuration with no logic, justify it explicitly in `PLAN_PROGRESS.md`.)
  - **Clean Architecture:** respect layer separation (e.g. domain/entities, use cases/application, adapters/interfaces, infrastructure), with the dependency rule always pointing toward the core/domain.
  - **SOLID:**
    - **S (SRP):** a single reason to change per class/module/function.
    - **O (OCP):** extensible through abstractions/composition without needlessly modifying stable code.
    - **L (LSP):** implementations are substitutable without breaking contracts.
    - **I (ISP):** small, specific interfaces.
    - **D (DIP):** business rules depend on abstractions, never on concrete details.
  - **Clean Code:** semantic names, short and cohesive functions, low nesting, guard clauses, no dead code or duplication.

## 4. Advancement Criterion and Checkpoint
Only consider the task done and move to the next one when:
- All **DoD** items are met.
- All new and existing unit tests are passing.
- The `PLAN_PROGRESS.md` file is updated with:
  - Status `DONE`
  - Summary of the verified DoD
  - List of files and unit tests created/changed
  - Relevant notes on SOLID / Clean Architecture

## 5. Continuous Execution in Auto Mode (Until the Plan Is Finished)
When the user requests autonomous / continuous execution of the main plan:
- Execute the tasks **in sequence, without stopping to ask for confirmation between one task and the next**, until all tasks are marked as `DONE` in `PLAN_PROGRESS.md`.
- **Only interrupt automatic execution** in case of a real blocker (e.g. a missing dependency or an unsolvable environment error, a test still failing after reasonable fix attempts in the TDD cycle, or a critical ambiguity involving destructive/architectural risk). In that case, mark the task as `BLOCKED` and record the exact reason and stopping point in `PLAN_PROGRESS.md`.
- When **all** tasks of the main plan are finished, deliver a consolidated report with: completed tasks, verified DoDs, files/tests created and points recommended for human review of the diff.

---

## Project context (dápé)

- **Main Plan:** `MAIN_PLAN.md` (tasks). **Design spec:** `docs/plan.md` (the "why" behind every task; read the sections a task points to). **Screens:** `docs/screens/`.
- Language rule (replaces any earlier one):
  - **English:** every code identifier (variables, functions, types, classes, modules), file and folder names, routes, JSON field names of APIs, the DB schema (schema, tables, columns, enums and their values, functions, triggers, policies, indexes, constraints, roles), the storage bucket name, log events, AI tool names, test descriptions (`describe`/`it`), comments and commit messages.
  - **Brazilian Portuguese (PT-BR):** everything the end user sees (screens, buttons, displayed error messages, e-mails, the content of `content/privacy.md` and `content/terms.md`, the AI's replies to the user). The AI system prompt is in English and instructs the model to always answer in PT-BR.
  - `docs/` and the plans: file names are English; prose may stay PT-BR, but every cited identifier uses the current English name.
  - The glossary in `docs/glossary.md` is mandatory and consistent across core, web, DB and tests. For a term outside the glossary: choose an English name, use it everywhere and add it to the glossary.
- Non-negotiable rules from the spec (apply to every task):
  - "AI reads and explains. Code calculates." No number shown to the user is produced by the AI.
  - Money is integer cents (`Cents`), never floating point. Interest intermediates in `BigInt`, one documented rounding rule (half-up).
  - `packages/core` is pure: no `Date`, `Date.now`, `Math.random`, I/O, React, DB or AI. "Today" is a parameter computed on the server in `America/Sao_Paulo`.
  - `user_id` always comes from the verified session, never from a request body or from the AI.
  - No financial data in logs (allowlist logger only). Never commit real financial data, secrets or `.env` files.
  - The Anthropic API key and the Supabase service-role key are server-only.
- Tasks tagged **[HUMANO]** in the plan need a person (accounts, keys, real bank statements, production deploy). Do not attempt them: mark them `PENDING (HUMANO)` in `PLAN_PROGRESS.md` and continue with the next task. They are not blockers for auto mode.

---

# dápé — regras de domínio

App de controle financeiro pessoal. Idioma do produto: **pt-BR**. Código em inglês, conforme `docs/glossary.md`.
Valores sempre em centavos (inteiro), nunca float. Formatar só na borda da UI.

## Vocabulário

| Termo | Significado |
|---|---|
| **Fatura** | Conjunto de lançamentos de um ciclo do cartão |
| **Fechamento** | Dia em que a fatura para de receber lançamentos: a compra feita nesse dia já entra na próxima |
| **Vencimento** | Dia em que a fatura é paga: no mesmo mês do fechamento se o dia do vencimento é maior que o do fechamento (fecha dia 3, vence dia 10); senão, no mês seguinte (fecha dia 25, vence dia 5) |
| **Ciclo** | Intervalo entre dois fechamentos: do dia do fechamento anterior até a véspera do próximo |
| **Teto de solvência** | Quanto a fatura PODE ser sem gerar buraco. Calculado, não escolhido |
| **Meta** | O que o usuário gostaria de gastar. Opcional e secundária |
| **Parcela** | Uma prestação de um parcelamento; entra na fatura no fechamento |
| **Vale** | Benefício (refeição/alimentação) que não passa pelo cartão nem pela conta |
| **Reserva** | Dinheiro guardado. Último recurso, nunca o primeiro |

## O cálculo central: em qual fatura cai uma transação

Toda transação PRECISA resolver isso. É a função mais importante do sistema.

```ts
function faturaDe(dataCompra: Date, diaFechamento: number, diaVencimento: number): { fechaEm: Date; venceEm: Date } {
  // Compra antes do dia do fechamento → fatura que fecha neste mês.
  // No dia do fechamento ou depois → fatura do mês seguinte.
  const fechaNesteMes = ultimoDiaValido(ano(dataCompra), mes(dataCompra), diaFechamento);
  const fechaEm = dataCompra < fechaNesteMes
    ? fechaNesteMes
    : ultimoDiaValido(ano(dataCompra), mes(dataCompra) + 1, diaFechamento);

  // Vence no mesmo mês se o dia do vencimento é maior que o do fechamento; senão, no mês seguinte.
  const mesesAteVencer = diaVencimento > diaFechamento ? 0 : 1;
  const venceEm = ultimoDiaValido(ano(fechaEm), mes(fechaEm) + mesesAteVencer, diaVencimento);
  return { fechaEm, venceEm };
}
```

`ultimoDiaValido` trata fevereiro e meses de 30 dias (fechamento dia 31 → dia 28/30).

### Casos que DEVEM ter teste

- Compra na véspera do fechamento → fatura que está fechando
- Compra no próprio dia do fechamento → fatura seguinte
- Fechamento dia 31 em fevereiro
- Virada de ano (dez → jan)
- Fechamento antecipado manual (ver abaixo)

### Fechamento antecipado

Bancos permitem fechar a fatura antes da data. Quando isso acontece, a data efetiva de
fechamento daquele ciclo muda e o ciclo seguinte fica mais longo. Guarde
`fechamento_efetivo` por fatura, separado do `dia_fechamento` do cartão.

### Parcelas

Parcelas entram na fatura **no fechamento**, não na data da compra original. Uma compra
parcelada de abril gera lançamentos em faturas futuras. Guarde o parcelamento como
entidade e projete as parcelas; não duplique transações.

## Invariantes

Violar qualquer uma destas é bug, não decisão de produto.

1. **Transação de terceiro nunca se mistura com gasto do titular.** `de_terceiro = true`
   entra no total devido ao banco e sai de TODAS as métricas de comportamento, tetos,
   categorias e gráficos. Sempre exibida em linha própria.

2. **O extrato do banco é a verdade.** Quando o calculado diverge do importado, criar
   `Divergencia { valor, periodo, status: pendente }`. **Nunca** ajustar um lançamento
   para fazer a soma fechar. Divergência pendente aparece na UI até ser conciliada.

3. **Nada é marcado como pago sem confirmação explícita do usuário.** Nem o que "deveria"
   ter sido pago. Nem o que tem débito automático.

4. **Dinheiro prometido não entra em projeção.** Reembolso, freela em negociação,
   ajuda de parente, bônus — campo `confirmado: boolean`. Só entra no cálculo quando
   `confirmado && recebido`. Antes disso aparece como cenário alternativo.

5. **Projeção sempre mostra o cenário realista ao lado do otimista** quando o histórico
   dos últimos 3 ciclos diverge da meta em mais de 15%.

## Cálculos

### Teto de solvência do ciclo

```
teto = renda_liquida
     + saldo_projetado_fim_mes_anterior
     − saidas_fixas_do_mes   // aluguel, escola, impostos, IPVA, etc.
```

Recalcular sempre que qualquer saída fixa mudar.

### Projeção de saldo acumulado

Nunca projete meses isolados. Rode o saldo:

```
saldo[0] = saldo_atual
saldo[n] = saldo[n-1] + renda − fatura[n] − saidas_fixas[n]
```

A UI destaca:
- o mês em que `saldo` fica negativo pela primeira vez
- o **mês mais negativo** (fundo do poço)
- o mês em que volta a positivo

Esses três marcos são o produto. Não escondê-los atrás de um resumo.

### Custo de vida

`custo_de_vida = fatura − parcelas`. Usar a **mediana dos últimos 3 ciclos** como base
realista, nunca a meta, a não ser que o usuário peça o cenário otimista.

## Regras do assistente (chat)

- Dá o número real, mesmo ruim. Não suaviza, não agrada.
- Responde "posso comprar X?" com o impacto no mês em que ele aparece, não com sim/não.
- Toda comparação (parcelar × à vista, PIX × cartão, adiar × agora) sai em reais **e**
  nomeia o mês afetado.
- Separa fato de estimativa em toda resposta.
- Avisa o custo em reais de: rotativo (~15% a.m.), parcelamento de fatura, intermediário
  de pagamento tipo PicPay (~5,3%).
- Trata a reserva como último recurso e diz quando ela está sendo consumida.
- Quando erra uma conta, assume em voz alta e refaz. Não esconde correção.
- Não usa linguagem de julgamento sobre a pessoa. Fala de números e de padrões.

## Padrões a detectar automaticamente

- Estouro recorrente na primeira semana após a virada da fatura
- Vale acabando antes do fim do ciclo → compra de mercado caindo no cartão
- Despesas de data fixa (aniversário, IPVA, matrícula, confraternização) tratadas como
  imprevisto em anos consecutivos → sugerir linha de orçamento com antecedência
- Categoria estourada 3 ciclos seguidos → sugerir revisar o teto, não a força de vontade

## Stack

Next.js (App Router) · TypeScript estrito · Tailwind · Postgres/Supabase · API Anthropic.

Datas sempre com timezone do usuário (`America/Sao_Paulo` por padrão). Nunca usar
`new Date()` sem timezone explícito em cálculo de ciclo — erro de um dia muda a fatura.
