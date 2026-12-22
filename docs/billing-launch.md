# Ligar a cobrança

Desenho: `docs/superpowers/specs/2026-12-22-billing-design.md`. Com `BILLING_ENABLED` diferente de `true`, nada é bloqueado.

## Antes
1. Decidir entre CPF e CNPJ com um contador (impostos e nota fiscal). A Stripe não troca o tipo de conta depois.
2. Preencher o e-mail de contato em `apps/web/src/content/terms.md` (`[E-MAIL DE CONTATO]`) e revisar termos e privacidade. Eles aparecem no app assim que forem publicados.
3. Abrir a conta na Stripe, ativar o Pix e criar dois preços mensais em reais: R$ 9,99 (Degrau) e R$ 19,90 (Escada).
4. No painel da Stripe: cadastrar a URL dos termos (o checkout exige o aceite) e configurar o portal do cliente (trocar de plano, atualizar pagamento, cancelar no fim do período).

## Testar no Preview, só com chaves de teste
5. Aplicar `supabase/migrations/0004_billing.sql` no banco usado pelo Preview.
6. Variáveis: `STRIPE_SECRET_KEY`, `STRIPE_PRICE_BASIC`, `STRIPE_PRICE_PLUS`, `STRIPE_WEBHOOK_SECRET`, `APP_URL`, `BILLING_ENABLED=true`.
7. Webhook apontando para `/api/billing/webhook` com os eventos `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid` e `invoice.payment_failed`. O Preview protegido por login da Vercel precisa de uma exceção para a Stripe alcançar a rota.
8. Testar: cartão, Pix Automático, assinatura durante o teste grátis (cartão e Pix), pagamento recusado, cancelamento, troca de plano, reembolso e exclusão de conta com assinatura ativa.
9. Importar duas faturas seguidas no Escada e conferir se as parcelas não se repetem.

## Lançar
10. Avisar quem já usa o app com pelo menos 7 dias de antecedência.
11. Aplicar a migração em produção, com a cobrança ainda desligada.
12. Trocar para as chaves e os preços reais, fazer uma assinatura no cartão e outra no Pix e reembolsar.
13. No mesmo dia de ligar, reiniciar o teste das contas atuais:
    `update app.subscriptions set trial_ends_at = now() + interval '7 days' where status = 'trialing';`
14. Ligar `BILLING_ENABLED=true` e publicar de novo.
15. Por duas semanas, olhar os logs `billing/webhook`, `billing/reconcile`, `billing/duplicate_subscription` e `billing/orphan_subscription` e o custo real por documento.

Para voltar atrás, basta desligar `BILLING_ENABLED`. As assinaturas continuam sendo cobradas na Stripe até serem canceladas lá.
