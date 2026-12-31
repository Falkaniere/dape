# Three last statements Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Execução nesta sessão, uma tarefa por commit, teste antes do código.

**Goal:** enviar até 3 faturas de uma vez pela Conversa e receber a projeção melhor e os padrões de gasto.

**Architecture:** o ritmo já existe no core; os padrões (`spendingHabits`) usam os mesmos ciclos. A tela `/documents/statements` lê os arquivos sem cartão e só atribui o cartão ao abrir cada conferência, da mais antiga para a mais nova: `assignPaymentMethod` compara com o que já foi anotado naquele momento, e a parcela repetida aparece desmarcada. O resultado é uma mensagem `system` da Conversa, que a IA não recebe como fala dela.

**Global Constraints:** centavos inteiros; core puro; número nenhum vem da IA; nada é pago sem confirmação; terceiros fora dos padrões; código em inglês, tela em pt-BR; sem migração.

## Ajustes ao desenho
- Os padrões usam os mesmos 3 ciclos do ritmo, e a mensagem diz os meses. Assim "gasto típico" é o mesmo número da projeção.
- Pagamento confirmado é anotado no vencimento (ou hoje, se ele ainda não chegou). Usar a data do saldo quando ela é anterior ao vencimento diria que o saldo já tinha o pagamento, o que a pessoa não disse.
- Só se pergunta sobre fatura fechada que a projeção ainda tira do saldo.

## Tarefas
1. **Core, padrões.** `packages/core/src/statement/spending-pace.ts` expõe `completeCycles(s, card, today, holidays): CompleteCycle[]` (mais novo primeiro, até 3); `spending-habits.ts` traz `spendingHabits(s, card, today, holidays): SpendingHabits | null`. DoD: terceiros, parcelas e contas não mudam nada; repetida = uma vez por ciclo, mesmo nome, valores até 10% distantes; primeira semana = 7 dias desde a abertura.
2. **Categoria lida.** `category` em `extraction-schema.ts`, prompt e `linesToInputs`; `ItemBatch.category`; `categories` em `/api/batches/:id/decide`; `LineCategory` na conferência. DoD: a sugestão é gravada, a troca vence a sugestão.
3. **Pagamentos.** `payStatement(..., 'due_date')`; `statementsToConfirm`; `GET /api/batches/payments?ids=`. DoD: uma fatura já paga ou anterior ao primeiro saldo não é perguntada; o saldo de hoje não cai.
4. **Resultado.** `use-cases/spending/get-habits.ts`, `components/spending/habits-wording.ts`, `POST /api/spending/habits` (grava a mensagem), pergunta `habits` em `query_numbers`. DoD: com menos de 3 ciclos diz quantas faltam e não fala de padrão.
5. **Tela.** `components/documents/{statements-import,statements-payment}.tsx`, `app/(app)/documents/statements/page.tsx`, link na Conversa e em Agora; `BatchesRepository.pendingStatementIds` para retomar. DoD: falha em um arquivo não perde os outros; PDF com senha; dois do mesmo mês; recarregar retoma.
6. **Fechar.** integração (3 faturas com parcelamento em comum), e2e, glossário, `PLAN_PROGRESS.md`.
