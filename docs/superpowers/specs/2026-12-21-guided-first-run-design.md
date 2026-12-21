# Primeiro acesso em passos guiados

**Escolha do Jonatas (2026-12-21):** passos guiados, sem IA. A conversa com IA desenhada em `docs/screens/first-run.dc.html` fica para depois.

## Problema
Depois do login a pessoa cai em `/map` sem dados. Nenhuma tela cadastra renda ou dívida, embora `/api/registry/{incomes,debts}` já existam.

## Solução
- `/map` redireciona para `/first-run` enquanto a pessoa não tem nenhuma conta. `/first-run` exige sessão e pode ser reaberta (Contas e o aviso de dados faltando no Mapa apontam para ela).
- Quatro passos, na ordem do design, com o progresso clicável:
  1. **Renda**: cria a primeira conta junto. Tipos: valor certo, varia (só o mínimo entra no cálculo) ou sem renda agora (cria só a conta).
  2. **Dívidas**: parcelas fixas viram lançamento parcelado (`/api/transactions`, a partir do próximo vencimento, como no golden 01); dívidas com juros viram `debts`, com saldo, taxa e pagamento obrigatórios, porque o Mapa não fecha sem os três.
  3. **Contas**: contas fixas (`bills`), com o formulário que já existe.
  4. **Guardado**: saldo de hoje de cada conta e outras contas com dinheiro.
- Cada passo salva na hora e lista o que já foi salvo, com "Remover". Sair no meio não perde nada: ao voltar, abre no primeiro passo sem dados.
- "Fazer depois" leva a `/accounts`.

## Regras
- Nenhum número vem da tela: o total das parcelas é feito em centavos inteiros e o servidor valida tudo de novo.
- Dívida nunca é apagada: remover grava `paid_off_at` = hoje (novo alvo `debt` em `archive`). Sem migration.
- Dois saldos no mesmo dia: vale o último informado. Antes valia o maior, e não dava para corrigir um saldo digitado a mais.

## Testes
Unitários por arquivo, integração (remover dívida, corrigir saldo no mesmo dia) e e2e do login até o Mapa.
