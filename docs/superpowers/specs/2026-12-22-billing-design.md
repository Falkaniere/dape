# Planos pagos (Degrau e Escada)

Desenho aprovado pelo Jonatas em 2026-12-21. Os identificadores são os do código.

## Regras
- Teste de 7 dias no cadastro, sem cartão, com os limites do Degrau (`basic`): 20 documentos no teste, teto de US$ 1 de IA.
- Degrau: R$ 9,99/mês, chat e 20 documentos por mês, teto de US$ 1,50. Escada (`plus`): R$ 19,90/mês, 60 documentos por mês, teto de US$ 3 e importação de até 6 arquivos de uma vez.
- Sem assinatura depois do teste: só-leitura (`read_only`) para a IA. Mapa, formulários manuais, exportação e exclusão de conta continuam.
- Documento conta quando a IA o lê com sucesso. O mês é o do calendário em São Paulo.
- Pagamento atrasado mantém o acesso por 7 dias. Cancelamento vale até o fim do período pago.
- Acesso é sempre calculado por `app.current_entitlement()`, nunca gravado.

## Provedor
Stripe (Checkout, portal do cliente, cartão e Pix Automático). Só o webhook muda o status, com idempotência em `app.billing_events`.

## Chave de lançamento
`BILLING_ENABLED`: desligada, nada é bloqueado.
