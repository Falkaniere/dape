> Brief do redesenho aprovado por Jonatas em 2026-12-28. Os dados são de exemplo. As telas estão em `screens/`.
> Duas diferenças em relação ao texto abaixo: o total a pagar das parcelas é R$ 5.352 (o que a tabela soma), não R$ 6.480; e os gastos futuros do cartão são dados de entrada no teste de referência, porque nenhuma regra única de ritmo gera os números da tabela.

Crie um artefato de Design (canvas com pranchetas) com o redesenho das telas do dápé, um app brasileiro de controle financeiro pessoal. É um desenho para eu aprovar antes de programar: não construa o app nem o banco de dados. Todo o texto das telas em português do Brasil.

QUEM USA E PARA QUÊ
Uma pessoa que usa cartão de crédito e termina o mês sem saber se vai faltar dinheiro. Ela abre o app no celular, por poucos segundos, com quatro perguntas:
1. Quanto ainda posso gastar nesta fatura sem criar um buraco?
2. Em que mês o dinheiro acaba, e em que mês volta ao azul?
3. O que está pesando?
4. Dá para comprar isso?
Cada tela responde a uma pergunta. A resposta vem primeiro, em uma frase com número. O detalhe vem depois ou ao tocar.

IDENTIDADE A MANTER
- Referência das telas atuais, se você conseguir abrir: https://claude.ai/artifact/Y7ocr6i3Tpd6TqLTavNRvq
- Símbolo: um buraco com uma escada que sobe até passar do nível do chão, e um ponto amarelo que é a pessoa.
- Cores: ameixa #3A1D28 (texto e terreno), azul céu #CFE4F4, amarelo #FFC02E (ação principal e ponto da pessoa), névoa #F3F8FC (fundo), verde #1B6B4A (dentro do teto), vermelho #A82E18 (só para passou do teto ou saldo negativo).
- Fontes: Gabarito nos títulos e números grandes; Atkinson Hyperlegible no texto.
- Tom direto, sem culpa e sem suavizar notícia ruim. Fala de números, nunca julga a pessoa.

NAVEGAÇÃO
Cinco abas embaixo no celular: Agora, Gastos, Conversa (no centro), Projeção, Contas. Ajustes fica num ícone no topo. No computador, as abas ficam no topo e a Conversa abre ao lado da tela.

VOCABULÁRIO
Use sempre os mesmos nomes: fatura, fechamento, vencimento, teto da fatura, parcela, saldo, terceiros. Não use "posição", "caixa", "avalanche" nem "competência". Na primeira vez em que "teto da fatura" aparecer, explique em uma linha: "o máximo que a fatura pode ter sem faltar dinheiro".

DADOS DE EXEMPLO (use exatamente estes; as contas fecham)
Hoje: quarta, 13 de janeiro de 2027. Renda: R$ 8.488, todo dia 5.
Saldo hoje: R$ 1.245. Faltam R$ 430 de contas em janeiro, então janeiro termina com R$ 815.
Fatura aberta: fecha segunda, 25 de janeiro (12 dias), vence 5 de fevereiro e será paga com o salário de 5 de fevereiro.
Teto da fatura: 8.488 (renda) + 815 (sobra de janeiro) − 5.100 (contas fixas de fevereiro) = R$ 4.203.
Fatura até agora: R$ 3.880 = 2.512 em gastos + 1.128 em parcelas + 240 de terceiros (compra do irmão).
Ainda cabem R$ 323, ou R$ 26,91 por dia até fechar.
No ritmo atual, a fatura fecha em R$ 5.203, R$ 1.000 acima do teto.

Categorias (gasto / teto): Mercado 1.180 / 1.100; Comer fora 512 / 450; Transporte 290 / 380; Saúde 190 / 300; Outros 340 / 455; Saída planejada do casal 0 / 150.

Parcelas: Geladeira R$ 412, 6 de 10, acaba em maio; Notebook R$ 436, 8 de 12, acaba em maio; Curso de inglês R$ 280, 4 de 11, acaba em agosto. Hoje somam R$ 1.128 por mês. Em junho caem R$ 848 e sobram R$ 280. Em setembro não resta nenhuma. Falta pagar R$ 6.480 no total.

Contas de janeiro: a pagar, Luz R$ 245 (dia 15) e Internet R$ 185 (dia 20). Já pagas, Aluguel R$ 2.600, Escola R$ 1.450 e Impostos R$ 620.

Projeção de 2027 no ritmo atual (mês: entra / sai / saldo no fim):
Jan 8.488 / 10.637 / 815
Fev 8.488 / 10.303 / −1.000
Mar 8.488 / 8.674 / −1.186
Abr 8.488 / 8.620 / −1.318
Mai 8.488 / 8.308 / −1.138
Jun 8.488 / 7.460 / −110
Jul 8.488 / 7.460 / 918
Ago 8.488 / 7.460 / 1.946
Set 8.488 / 7.180 / 3.254
Out 8.488 / 7.180 / 4.562
Nov 8.488 / 7.180 / 5.870
Dez 8.488 / 9.300 / 5.058
O dinheiro acaba em fevereiro. O fundo do poço é abril, com −R$ 1.318. Volta ao azul em julho.
Se a pessoa parar no teto só nesta fatura, o saldo no fim de cada mês, de janeiro a dezembro, fica: 815, 0, −186, −318, −138, 890, 1.918, 2.946, 4.254, 5.562, 6.870, 6.058. Volta ao azul em junho.

Reserva: R$ 3.000, fora da projeção. Um mês de contas fixas custa R$ 5.100.

TELAS (celular, 390 × 844; se precisar de mais altura, deixe a prancheta mais alta)

1. Agora
Pergunta: quanto ainda posso gastar? Destaque: "Ainda cabem R$ 323 nesta fatura", com "R$ 26,91 por dia até fechar, em 12 dias". Logo abaixo, uma barra da fatura contra o teto, separando gastos, parcelas e terceiros. Depois, uma linha de consequência: "No ritmo atual, a fatura passa R$ 1.000 do teto e fevereiro termina em −R$ 1.000". Uma linha diz quando fecha, quando vence e com qual salário será paga. Ao tocar no teto, abre a conta que chega nele. Saldo de hoje e próxima conta aparecem pequenos. Botão "Lançar gasto" sempre à vista.

2. Agora, acima do teto
Mesma tela com a fatura em R$ 4.610: passou R$ 407 do teto. O vermelho toma o destaque e deve incomodar. Diga a consequência e ofereça um próximo passo.

3. Gastos
Pergunta: o que está pesando? Frase: "Mercado e Comer fora passaram do teto". Barras por categoria com gasto e teto, as estouradas primeiro. Terceiros em linha própria, fora das categorias: "Do seu irmão: R$ 240. Você deve ao banco, mas não é gasto seu". Abaixo, os lançamentos da fatura por dia, com busca. Tocar em um deles permite corrigir ou desfazer.

4. Projeção
Pergunta: quando acaba e quando volta? Frase: "O dinheiro acaba em fevereiro e volta ao azul em julho". A escada mostra o saldo no fim de cada mês, com o chão em zero e três marcos: acaba, fundo do poço, volta ao azul. Tocar num degrau mostra o valor. Uma segunda linha discreta mostra "se parar no teto nesta fatura". Abaixo, a tabela dos 12 meses com Entra, Sai e Saldo, inteira na largura do celular, com os três marcos destacados. Tocar num mês abre o que compõe a saída.

5. Contas
Pergunta: o que vence e o que acaba? Contas a pagar com botão "Já paguei" em cada linha e as pagas recolhidas. Depois, as parcelas: quantas faltam, quando cada uma acaba e o alívio por mês, com destaque para "Em junho caem R$ 848 por mês".

6. Conversa, com lançamento
A pessoa escreve "mercado 84,90". O cartão de conferência mostra valor, categoria, cartão, "Entra na fatura que vence em 5 de fevereiro" e "Depois disso, cabem R$ 238,10", com "Está certo" e "Corrigir". Nada é anotado antes do toque. Clipe para foto, PDF ou planilha.

7. Conversa, com "dá para comprar?"
A pessoa pergunta: "dá para comprar uma TV de 1.800?". A resposta não é sim ou não: compara três opções lado a lado, cada uma com o pior mês e a volta ao azul.
- 10x de R$ 180 agora: pior mês é abril, −R$ 1.858; volta ao azul em agosto.
- À vista no cartão agora: pior mês é abril, −R$ 3.118; volta ao azul em agosto.
- À vista no cartão em setembro, para pagar em outubro: não piora nenhum mês negativo; outubro termina com R$ 2.762.
Marque o que é fato e o que é estimativa.

8. Conferir documento
Lista lida de uma fatura em PDF, com possível duplicata desmarcada e a soma conferida com o total. Mostre uma diferença de R$ 47 em relação ao banco como pendência: "O app não ajusta números para fechar a conta". Ações: conferir agora ou deixar pendente.

9. Seu dinheiro
Abre ao tocar no saldo em Agora. Mostra o saldo de cada conta com "Atualizar saldo" e a reserva, protegida: "R$ 3.000 de R$ 5.100, um mês de contas fixas. Não entra na projeção".

10. Primeiro acesso
Um passo por tela: renda e dia do salário; cartão, com fechamento e vencimento, ou envio da última fatura; contas fixas; saldo de hoje. Desenhe o passo do cartão e o resultado final, que já é a tela Agora.

11. Agora sem dados suficientes
Falta informar o cartão. Diga o que falta e ofereça uma única ação. Não mostre teto nem número inventado.

COMPUTADOR (1440 × 900)
12. Agora com a Conversa aberta ao lado.
13. Projeção com a escada e a tabela dos 12 meses.

REGRAS QUE O DESENHO NÃO PODE QUEBRAR
- Gasto de terceiros entra no total devido ao banco, mas nunca nas categorias. Sempre em linha própria.
- Nada aparece como pago sem a pessoa confirmar.
- Dinheiro prometido por alguém não entra na projeção; se aparecer, é como cenário à parte.
- Estimativa vem marcada como estimativa.
- Cor nunca é o único sinal: junte texto ou ícone. Texto com contraste de 4,5 para 1 e áreas de toque de pelo menos 44 px.

COMO QUERO O DESENHO
- Um único destaque por tela. Se dois números disputam atenção, rebaixe um.
- A escada é o elemento marcante e aparece grande só em Projeção. O resto é quieto.
- Evite a grade de cartões brancos iguais: use linhas, espaço e tamanho de letra para separar. Cartão só para o que se toca ou confirma.
- Formulários curtos: valor, o que foi e cartão; o resto em "Mais detalhes".
- Antes de entregar, veja cada prancheta renderizada e corrija texto cortado, valor quebrado em duas linhas e número diferente dos dados acima.

Ao terminar, diga em poucas linhas quais escolhas você fez que eu preciso confirmar.
