# Três últimas faturas na Conversa

**Pedido (Jonatas, 2026-12-31):** "faça um incremento no chat... caso o usuario envie as 3 ultimas faturas o app já conseguiria ter uma projeçao melhor, certo? De gastos, padrão e comportamentos". **Estado:** desenho, aguardando aprovação. Nenhum código escrito.

## O que já existe

- O ritmo é a mediana por dia dos 3 últimos ciclos fechados (`packages/core/src/statement/spending-pace.ts`). Fatura lida de documento conta como ciclo completo. Com 3 faturas, a projeção passa a ter base desde o primeiro dia, sem mudar o cálculo.
- A Conversa lê um documento por vez e abre a conferência em outra tela.

## O que falta

1. **Enviar as três juntas.** Hoje são três idas e voltas, sem nada que diga por que vale a pena.
2. **Ordem.** O parcelamento grava a parcela impressa e as seguintes. Se a fatura nova entra antes da antiga, a antiga não reconhece a compra e cria as parcelas de novo: contagem dobrada. Da mais antiga para a mais nova, a repetição é reconhecida.
3. **Faturas já pagas.** Para quem informou saldo antes do vencimento delas, uma fatura antiga sem pagamento anotado sai do saldo de novo. Num teste com faturas de novembro, dezembro e janeiro e saldo informado desde outubro, as três saíram.
4. **Padrões.** As compras lidas entram sem categoria e nenhuma tela compara ciclos.

## Comportamento

1. No clipe da Conversa, "Enviar as 3 últimas faturas" aceita até 3 PDFs ou fotos (um arquivo por fatura) do mesmo cartão. Uma ou duas também servem, e o app diz em quantas se baseou. PDF com senha é destravado no aparelho, como hoje.
2. O app lê todas, uma por vez, mostrando "Lendo 2 de 3". Falha em uma não perde as outras.
3. Cartão perguntado uma vez. Sem cartão cadastrado, usa o que a fatura diz, como no primeiro acesso.
4. Conferência da mais antiga para a mais nova, com as regras atuais: repetidas desmarcadas, compra de outra pessoa separada, diferença vira pendência.
5. Uma pergunta única: "Quais destas você já pagou?". Nada vem marcado. O pagamento é anotado no vencimento, ou no dia do saldo informado se for antes, para não descontar do saldo de hoje.
6. A Conversa mostra o resultado, escrito pelo código:
   - gasto típico por fatura, sem parcelas, e o que muda no fim do mês;
   - as três categorias que mais pesam;
   - quanto do gasto cai na primeira semana do ciclo;
   - cobranças que se repetem nas três faturas, com o mesmo nome e valor parecido;
   - quanto é fato e quanto é estimativa.
7. Depois, "qual é o meu padrão de gastos?" responde com os mesmos números.

## Regras

- A IA copia o texto da fatura e sugere a categoria. Todo número vem do `packages/core`.
- A categoria sugerida pode ser trocada na conferência e em Gastos.
- Compra de terceiro, parcela e conta paga no cartão ficam fora dos padrões.
- Padrão só é dito com 3 faturas seguidas. Com menos, só o gasto típico, com o aviso.
- Sem julgamento: "R$ X nos 7 primeiros dias", nunca "você exagera".
- Cobrança repetida só é mostrada. Não vira conta fixa sozinha, porque contaria duas vezes.

## Casos de borda

Mesma fatura duas vezes; mês faltando no meio; faturas de cartões diferentes; vencimento ilegível; a fatura ainda aberta enviada como fechada; parcelas com centavos diferentes entre faturas, que a comparação por valor exato não reconhece.

## Peças

- core: `statement/spending-habits.ts` (padrões, função pura).
- web: envio múltiplo no painel do clipe, fila de conferência, pergunta de pagamento, `use-cases/documents` para pagar várias, categoria no esquema de extração, uma pergunta nova em `query_numbers`.
- Sem migração prevista.

## Custo e plano

- Estimativa anterior, não medida: cerca de US$ 0,035 por documento, US$ 0,11 pelas três, dentro do limite de US$ 2 por mês.
- Enviar vários meses de uma vez estava reservado ao plano Escada (PR 64, em pausa). Esta versão fica aberta a todos, porque os planos não estão no ar. A trava pode entrar quando eles voltarem.

## Testes

Unitário para cada arquivo com lógica; propriedade: padrões não mudam quando entram compras de terceiros ou parcelas; integração: três faturas com um parcelamento em comum geram cada parcela uma vez; e2e do envio ao resultado com IA simulada. Fatura real continua dependendo de uma pessoa.
