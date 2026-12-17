# Telas do dápé (referência visual)

Fontes das telas desenhadas no canvas de design do Claude
(https://claude.ai/artifact/Y7ocr6i3Tpd6TqLTavNRvq). Cada `.dc.html` é uma prancheta 390×844
(celular), exceto `Computador.dc.html` (desktop). Os arquivos dependem do runtime do canvas
(`./support.js`), então **não abrem sozinhos no navegador**: servem de referência de layout,
texto, cores e tipografia para a implementação em `apps/web`.

| Arquivo | Tela | O que mostra |
|---|---|---|
| `Comeco.dc.html` | Começo | Boas-vindas: "Saia do buraco um mês de cada vez" e o botão "Montar meu mapa" |
| `Primeira.dc.html` | Primeira conversa | Onboarding pelo chat (Renda, Dívidas, Contas, Guardado); leitura de fatura PDF e foto do contrato; confirmação "Está certo / Corrigir" |
| `Mapa.dc.html` | Mapa | "Você sai do buraco em maio", quanto falta para o chão, gasto por dia, alerta de mês que não fecha |
| `Conversa.dc.html` | Conversa | Simulação ("TV de 1.800 em 10x?"), lançamento rápido com "Desfazer" (protótipo interativo) |
| `Contas.dc.html` | Contas | Contas a pagar por período e parcelas com o mês em que acabam |
| `Reserva.dc.html` | Reserva | "Primeiro o chão, depois a reserva"; onde o dinheiro está; o app não indica investimentos |
| `Computador.dc.html` | No computador | Mapa em tabela mensal + conversa lado a lado |
| `canvas.json` | — | Índice do canvas (posição e tamanho das pranchetas) |

## Identidade visual extraída

- Fontes: **Gabarito** (títulos, 500/700/800) e **Atkinson Hyperlegible** (texto, 400/700), via Google Fonts.
- Cores recorrentes: destaque amarelo `#FFC02E`, texto principal `#3A1D28`, texto secundário `#69525C`.
- Navegação inferior com 4 abas: Mapa, Conversa, Contas, Reserva.

> Os números nas telas são exemplos de layout. No app, todo número vem do banco ou do core
> (ver `docs/plano.md`). O protótipo de `Conversa.dc.html` usa `parseFloat` só como demonstração:
> o app real usa `lerValorBR` em centavos inteiros.
