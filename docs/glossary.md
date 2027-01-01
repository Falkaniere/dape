# Glossary (PT-BR → English)

Mandatory across `packages/core`, `apps/web`, the database, `eval/`, `scripts/`, tests and docs. User-visible text stays in PT-BR; everything else uses the English names below. A term outside this list: pick an English name, use it everywhere, and add it here.

## Domain

| PT-BR | English | Notes |
|---|---|---|
| lançamento | transaction | table `transactions` |
| conta | account | |
| cartão | card | |
| fatura | statement | |
| dívida | debt | |
| compromisso | bill | recurring payable (`bills`) |
| mudança de compromisso | bill change | table `bill_changes`: new amount and due day from a month on |
| renda | income | table `incomes` |
| terceiro | counterpart | table `counterparts` (nickname only) |
| a receber | receivables | table `receivables` |
| parcela | installment | |
| saldos informados / âncora | reported_balances / anchor | table `reported_balances` |
| competência | reference_month | type `ReferenceMonth`, `'YYYY-MM'` |
| Centavos / DataCivil / Ppm | `Cents` / `CivilDate` / `Ppm` | branded types |
| Resultado<T,E> | `Result<T,E>` | `{ ok: true; value } \| { ok: false; error }` |
| posição / caixa | position / cash | |
| valor | amount (money) / value (generic) | `amount_cents`, `Result.value` |
| data (lançamento) | date | column `date`; payload JSON of a proposal is `data` (old `dados`) |
| sobra / estratégia da sobra | surplus / `surplus_strategy` | `avalanche`, `manual_order` |
| mês de saída | exit month | `exitMonth` |
| degrau | step | `Step` |
| piso / "o chão" | floor | UI keeps "o chão" |
| estorno | reversal | |
| desfazer / expurgo | undo / purge | |
| proposta / lote / documento | proposal / batch / document | |
| mensagem / conversa | message / conversation | |

## Screens, routes and modules

Mapa/Contas/Reserva/Conversa/Ajustes/Começo/Entrar → `map` / `accounts` / `reserve` / `chat` / `settings` / `onboarding` / `sign-in`; Primeiro acesso → `first-run`. Routes: `/api/first-run/no-card`, `/api/transactions`, `/api/proposals/[id]/confirm`, `/api/batches/[id]/{decide,reopen,payment-method,paid}`, `/api/documents`, `/api/map/settlement`, `/api/registry/[type]`, `/api/profile/{delete,export}`, `/api/ai/consent`, `/api/tasks/purge` (cron).

## Database

| PT-BR | English |
|---|---|
| usuarios / preferencias / consentimentos | `profiles` / `preferences` / `consents` |
| conversas / mensagens | `conversations` / `messages` |
| documentos / lotes / propostas | `documents` / `batches` / `proposals` (bucket `documents`) |
| uso_ia / uso_ia_mensal | `ai_usage` / `ai_usage_monthly` |
| idempotencia / eventos | `idempotency_keys` / `events` |
| versao_dados | `data_version` |
| app_privilegiado | `app_privileged` |
| travar_usuario / criar_usuario | `lock_user` / `create_profile` |
| reservar_custo_ia / acertar_custo_ia | `reserve_ai_cost` / `settle_ai_cost` |
| registrar_evento / _consentimento / _idempotencia | `record_event` / `record_consent` / `record_idempotency` |
| revogar_consentimento / expurgar_expirados | `revoke_consent` / `purge_expired` |
| inicio / fim (compromissos, rendas) | `start_date` / `end_date` (`end` is reserved in SQL) |

Enums: `account_type` (checking, savings, cash, reserve, investment); `transaction_type` (expense, income, transfer, statement_payment, debt_payment, reversal); `transaction_source` (…, photo); `recurrence` (monthly, yearly, once); `income_type` (fixed, one_off, variable); `message_role` (user, assistant, system); `proposal_status` (pending, confirmed, discarded, expired); document status (uploaded, processed, failed, deleted).

## Names invented outside the original glossary

- `reopen` (reabrir): a discarded or unfinished document batch goes back to review (`/api/batches/[id]/reopen`, `use-cases/documents/reopen-batch.ts`).
- `registry` (cadastros): the manual registration of accounts, cards, bills, debts, incomes and balances (`/api/registry/[type]`, `use-cases/registry`).
- `first-run` (primeiro acesso): the guided steps in `/first-run` (`incomes`, `card`, `bills`, `savings`) that end in Agora; `noCard` (não uso cartão) is a choice kept in the cookie `dape-no-card`, for which Agora answers with the `month_end`; `tour` (tour) starts once at the end, over Agora; `installment plan` (parcelas fixas) is what is left of a loan, stored as an installment expense.
- `statement import` (envio da última fatura): the optional page `/first-run/statement`; `statement month` is the due-date month of the card statement a line was read from.
- `handler` (portão): HTTP-agnostic entry point of a use case (`handleRegistry`, `handleMap`, …).
- `payment method` / `paymentMethod` (meio): the account or card a transaction is paid with.
- `DbTransactionExecutor` / `withUserDbTransaction` (executor transacional): runs a function inside the user's DB transaction.
- `direction` (natureza): `debit` / `credit` / `unknown` on an extracted document line.
- `bank_statement` (extrato): account statement document type (as opposed to a card `statement`).
- `profile` (conta do usuário): account-level operations (`/api/profile/*`, `use-cases/profile`, `deleteProfile`).
- `inflows` / `outflows` (entradas / saídas), `monthEndCash` / `monthEndPosition` (fim de mês).
- `parseBrlAmount`, `parseDateText`, `parseInterestText`, `parseInstallmentsText` (lerValorBR, lerDataTexto, …).
- `confirmAnyway` / `confirm_anyway` (confirmarMesmoAssim), `reversedId` (estornaId), `transactionProposalId` (propostaDoLancamentoId).
- `shortfall` (quanto falta): first month that a simulated purchase leaves with negative cash, or more negative, with the missing amount and what was already missing (`amountBefore`); `SimulationComparison` (comparação da simulação) is the before/after of a simulated purchase shown on the screen.
- `next bill` (próxima conta): the oldest overdue unpaid bill or, without any, the nearest one.
- `acknowledgedDuplicates` / `acknowledged_duplicates` (duplicatas avisadas): checked lines whose duplicate warning was on the screen.
- `month settlement` (acerto do mês): the question about which bills and incomes of the current month the reported balance already had (`/api/map/settlement`, `use-cases/settlement`); `settledInflows` / `settledOutflows` are what the balance already contains of the month.
- `open statement` (fatura aberta): the statement a purchase made today enters; `statement cycle` (ciclo) goes from the previous closing day (`opensAt`) to the day before this one (`endsAt`). `hasClosed` (fatura fechada): true from the closing day on, that day included.
- `statement line` (lançamento da fatura): one charge or credit of a statement, of a `kind`: `spending` (gasto à vista), `installment` (parcela) or `third_party` (terceiros). `counterpart` on a purchase is the nickname of who it belongs to.
- `statement departure` (saída da fatura): the day a statement leaves the account, and what was paid when the user confirmed it; `advance` (adiantamento) is what was paid without settling it, while it was open or only a part; `owed` is what is left.
- `ceiling` (teto da fatura): how large the statements due in a month can be without the balance ending below zero; `category ceiling` (teto da categoria) is chosen by the user. `left` (ainda cabem), `perDay` (por dia), `projected` (estimativa de fechamento), `atCeiling` (se parar no teto).
- `dueDateShortfall` (falta no vencimento): what is missing on the due date when the income only arrives later in the month.
- `spending pace` (ritmo atual): median per day of the last 3 complete closed cycles; `upcoming` is what is still to be spent until the closing, `perCycle` a whole future cycle.
- `outlook` (Projeção): the screen (`/outlook`, `getOutlook`); `scenario` is the same months if the statement stops at the ceiling. `balance outlook` (projeção de saldo): 12 months of running balance; `balance turns` are the months it crosses zero (`runsOutAgain` = fica negativo de novo); `outlook marks` (marcos): `runsOut` (acaba), `lowest` (fundo), `recovers` (volta).
- `payable` (a pagar): a bill, card statement, account installment or planned debt payment of a month (`monthPayables`); `paid item` (paga) has a recorded payment. `installment relief` (alívio das parcelas): the month in which the most stops leaving. Routes: `/api/bills/payments` (`use-cases/bills`).
- `unpaid statement` (fatura a pagar): a statement with something `owed` and no payment that settles it; `overdue statement` (fatura vencida sem confirmação) was due up to the reported balance, in this month or in one that is over (since the first reported balance), and still leaves the cash in the current month (`leaving month`) until the user says it was paid.
- `reported total` (total cobrado pelo banco): what the bank charged in a statement when the user says it is less than the app calculates; it settles the statement without changing any entry. `settled statement` (fatura quitada).
- `cashToday` / `accountToday` (saldo hoje): last reported balance plus what was recorded since; an unconfirmed statement payment never lowers it.
- `now` (Agora): the first screen (`/now`, `getNow`); its `highlight` is the open statement against the ceiling, or what is `missing` / `incomplete` to know it. `nextDue` (próxima conta) is the nearest unpaid bill or closed statement. `excess` is how much passes the ceiling.
- `spending` (Gastos): the screen (`/spending`, `getSpending`) of the open statement by category and transaction; without a card, of the month (`basis`). `outsideCard` (fora do cartão) is what was spent in the month without a card. `openSpending` / `accountSpendingLines` are the lines behind it.
- `category ceiling` (teto da categoria): table `category_ceilings`, `null` amount = category without a ceiling. `NO_CATEGORY` (Sem categoria) is what was not classified; `classify` (classificar) sets it.
- `payback` (anotar quando pagar): income linked to a receivable; what someone else still owes the user goes down by it.
- `correction` (corrigir): undo and record again in one step; `replaces_transaction_id` is the transaction that leaves.
- `sheet` (painel que sobe): bottom dialog over the screen.
- `installment plan` drops (alívio): months in which less leaves in installments than in the month before.
- `purchase comparison` (comparação de compra): what the balance does without the purchase (`without`) and with each `option`: `installments` (parcelado), `now` (à vista agora), `later` (à vista mais tarde, on the `chosen` date or the first month `found` in which it fits). `worsens` is making a month negative, or a negative one worse. `PurchaseSimulation` adds what the user `said`.
- `expense preview` (prévia do gasto): what the proposal card says before confirming: the statement it goes to, what `fits` before and after, and the categories left `overCeiling`.
- `query_numbers`: the AI tool that reads the sentences of the screens (`left_to_spend`, `outlook`, `month`, `spending`, `bills`).
- `decline_off_topic`: the AI tool that declines a request outside personal finances; the refusal text is fixed (`off_topic`) and written by the app.
- `document check` (conferência): the checked lines, what was already `recorded` and the balance `carried` (saldo da fatura anterior) against the document total. `discrepancy` (pendência) is what does not match: table `discrepancies`, `pending` until the user makes it `resolved`; the app never adjusts it. `left out` is an unchecked line nothing in the app explains; `recordedAs` is the transaction (or installment) an unchecked line may repeat, and each one explains a single line.
- `repeated lines` (linhas repetidas): lines of one document equal to an earlier one; the second is a possible duplicate (`same_document`).
- `spreadsheet` (planilha): `.csv` or `.xlsx`, read by code and never sent to the AI.
- `money` (Seu dinheiro): the screen (`/money`, `getMoney`): balance, how the month ends (`monthEnd`, `after` what is left to pay) and the reserve. `saved` is what the reserve accounts hold, or null while one of them has no reported balance; `goal` (meta) is one month of bills.
- `card days` (dias do cartão): the closing and due days of a card; `card days correction` is what changes when they were registered wrong (`moves` of installments, dates of statements). Route: `/api/cards/days`.
- `tour` (tour do app): the walk over the real screen (`/now?tour=1`, `components/tour`), one lit part (`light`) per step; `data-tour` marks what a step (`target`) points at.
- `install` (adicionar à tela inicial), `offer` (oferta de instalação do navegador), `snooze` (adiar o convite, no Android), `shown` (já mostrado, no iPhone: uma vez por navegador, cookie `dape-install-shown`).
- `registry match` (algo já cadastrado): the month of a registered bill or income a new transaction may be (`registryMatches`). The `registry answer` is that match or `apart` (à parte); without it nothing is recorded. `linked` is the match the user confirmed, `offer` the one shown on a line of a document.
- `month shortfall` (falta dinheiro no mês): the first month before the one of the statement that ends below zero.
- `balance note` (o saldo fica como está): why an entry dated up to the day of the reported balance does not move it.
- `session refresh` (renovação da sessão): the proxy trades the refresh token for a new session. `sign out` (sair da conta) ends the session of this browser only.
- `spending habits` (padrão de gastos): what the last 3 complete statements in a row say (`spendingHabits`): usual spending, largest categories, `first week` (the first 7 days of each cycle) and `recurring` (cobrança que se repete nas 3). `habits` is also the question of `query_numbers`.
- `complete cycle` (ciclo completo): a closed statement whose purchases are all in the app (`completeCycles`).
- `statements import` (enviar as últimas faturas): up to 3 card statements at once (`/documents/statements`), reviewed from the oldest. `recorded` is a file reviewed before; `left out` (de fora) one that could not be used; `statements to confirm` the closed ones still leaving the balance; `on due date` records the payment on the due date.
- `waitlist` (lista de espera): table `waitlist`, e-mails without an account; the row leaves when the account is created. `invite` (convite, "liberar acesso") is its `invited_at`. `invite only` (cadastro por convite): `signup_settings.invite_only`, which closes the sign-up in the database (`guard_signup`) and shows `ComingSoon` ("em breve") in `/onboarding`. `admin` (quem convida): table `admins`. `visitor` is who has no session. Routes: `/api/waitlist`, `/api/invites`, screens `/invites` and `/privacy`.
- `DAPE_RELOGIO_FIXO` and every other environment variable keep their original names (already registered in Vercel).

## Deliberately kept in Portuguese

User-visible text; user vocabulary parsed from free text (`hoje`, `ontem`, month names, `à vista`, `mil`, `reais`, …); the word the user types to confirm deletion (`excluir`); sample data in tests (names, merchants, descriptions).
