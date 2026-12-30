# Tour do app no fim do primeiro acesso

**Pedido (Jonatas, 2026-12-30):** "um tour ou onboarding para primeiros usuarios". O cadastro guiado (`/first-run`) já existe; falta apresentar as telas.

## Escolha

Tour sobre a tela de verdade, logo depois do cadastro: a pessoa vê o próprio número e aprende onde cada coisa fica. Alternativas descartadas: telas de apresentação antes do cadastro (mais uma etapa antes de ver valor, e `/onboarding` já apresenta o app) e um aviso por tela na primeira visita (exige guardar o que já foi visto).

## Comportamento

- "Ver como estou agora", no fim do primeiro acesso, abre `/now?tour=1`. O tour substitui o aviso de boas-vindas, que dizia o mesmo que o primeiro passo.
- Seis passos: número principal, Lançar gasto, Gastos, Conversa, Projeção e Contas. O texto do primeiro depende do que Agora consegue responder. Um passo cuja parte não está na tela é pulado, e a contagem acompanha.
- Próximo, Voltar, Pular tour; Esc e o gesto Voltar também encerram. No fim, o endereço volta a `/now`, então recarregar não repete.
- Ajustes tem "Ver o tour" para rever. Quem já usa o app não vê o tour sozinho.
- O convite de adicionar à tela inicial espera a próxima tela: não abre sobre o tour nem logo depois.
- Nada é guardado no banco: sem migração.

## Peças

- `components/tour/steps.ts`: os passos e o endereço. `place-card.ts`: onde ficam a luz e o cartão, funções puras. `tour.tsx`: o `<dialog>` nativo, que cuida do foco.
- `data-tour` marca as partes. Uma aba existe nas duas navegações; vale a que está visível.
