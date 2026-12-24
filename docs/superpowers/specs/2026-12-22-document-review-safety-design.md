# Envio de PDF na Conversa: esperar a leitura e não perder lançamentos

**Pedido do Jonatas (2026-12-22):** bloquear o campo do chat enquanto o PDF carrega e melhorar a revisão, porque ele descartou todos os lançamentos sem querer. **Status:** aprovado pelo Jonatas em 2026-12-24, com "Desfazer depois". Plano em `docs/superpowers/plans/2026-12-24-document-review-safety.md`.

Parte da `main`. Os PRs 57 a 65 (planos pagos) ficam em espera e não são dependência.

## Problemas encontrados no código

1. **O chat aceita mensagem durante o envio e a leitura.** `DocumentSubmission` guarda esse estado só para si; `ChatClient` não fica sabendo.
2. **"Descartar" fica ao lado de "Confirmar" e vale na hora.** Não há confirmação nem desfazer.
3. **Descartar bloqueia o arquivo.** O mesmo PDF enviado de novo responde "Este arquivo já foi enviado" e para ali. O mesmo acontece quando a pessoa fecha a página no meio da revisão.
4. **"Confirmar todas" pode descartar tudo.** O campo da conta começa em "Não sei (eu pergunto depois)", mas a Conversa nunca pergunta. Sem conta, todas as linhas ficam incompletas, as caixas ficam travadas, e "Confirmar todas" anota 0 e descarta o resto.
5. **Fechar o clipe apaga a revisão da tela**, porque o painel é desmontado.

## Solução

### 1. Campo bloqueado durante o envio e a leitura
- Enquanto o arquivo é enviado ou lido, o campo, o botão Enviar e o clipe ficam desabilitados. O campo mostra "Lendo o documento…". O texto já digitado é mantido.
- O bloqueio termina em sucesso, falha ou erro de rede. Durante a senha do PDF e a revisão, o chat fica livre.
- `ChatClient` oferece um contexto (`DocumentBusyContext`); `DocumentSubmission` avisa quando está ocupado. Assim a página do chat não muda.
- O painel do clipe passa a ser escondido, e não desmontado.

### 2. Revisão com uma ação principal
- "Confirmar todas" e "Confirmar selecionadas" viram um só botão: **"Anotar N lançamentos"**, com N igual às caixas marcadas. Com N = 0, fica desabilitado. As linhas completas e sem suspeita de duplicata já começam marcadas, então o caso comum continua a um toque.
- Se há linhas desmarcadas, um aviso acima do botão diz quantas não serão anotadas.
- **"Descartar todos"** vira um link de texto, abaixo e separado do botão.
- A API de decisão não muda.

### 3. Desfazer o descarte
- Depois de descartar, a tela diz "Nenhum lançamento foi anotado." e mostra **"Desfazer"**. O toque traz a revisão de volta, sem nova leitura pela IA.
- Enviar o mesmo arquivo de novo, na Conversa, abre a revisão com "Você já enviou este arquivo. Estes são os lançamentos que eu li." Vale também para a revisão interrompida.
- No primeiro acesso, "Desfazer" funciona igual. Reenviar o arquivo por lá orienta a usar a Conversa.
- **Quando dá para reabrir:** nenhum lançamento do lote foi confirmado e as propostas têm menos de 7 dias. Esse já é o prazo delas nos termos. Fora disso, vale a mensagem atual.
- Ao reabrir, a suspeita de duplicata é recalculada, porque a pessoa pode ter lançado algo à mão nesse meio-tempo.
- O arquivo continua sendo apagado no prazo do descarte: a revisão usa só as propostas guardadas.

### 4. Perguntar a conta quando ela falta
- Se a leitura termina sem conta, a Conversa pergunta "De qual conta ou cartão é o documento?" antes da revisão, com um botão para cada opção. Sem nada cadastrado, mostra um link para Contas.
- O caso de uso que hoje aplica só cartão (`assignCard`) passa a aceitar também conta, para despesas e receitas.

## Contratos
- `POST /api/batches/:id/reopen`, sem corpo → `{ type: 'batch', batchId, items }`; 404 se não existe, é de outra pessoa ou não pode ser reaberto. Repetir a chamada dá o mesmo resultado.
- `POST /api/documents` com arquivo repetido passa a incluir `batch_id` quando a revisão pode ser aberta.
- `POST /api/batches/:id/card` vira `POST /api/batches/:id/payment-method`, com `{ payment_method_id }`. O primeiro acesso é o único cliente e muda junto.
- Sem migration: as permissões atuais já cobrem as colunas alteradas (`proposals.status`, `batches.decided_at`).

## Erros
- "Desfazer" falhou: a mensagem aparece e o botão continua disponível.
- Dois toques em "Desfazer": o segundo não muda nada.

## Testes
- Unitário para cada arquivo alterado, com o teste escrito antes.
- Integração no Postgres: descartar, reabrir e confirmar; lote com confirmação não reabre; lote de outra pessoa dá 404; proposta vencida não reabre.
- E2E: com um lote semeado no banco, descartar, desfazer e anotar.

## Fora do escopo
- Reler com a IA um arquivo descartado há mais de 7 dias.
- Recuperar só as linhas desmarcadas quando outras já foram anotadas.
- Bloquear o campo enquanto a IA responde a uma mensagem comum (hoje só o envio fica bloqueado).

## Conflito com os planos pagos
Os PRs 59, 62 e 64 mexem em parte dos mesmos arquivos (envio, chat e seletor). Se esta melhoria entrar antes, eles precisarão de um ajuste de merge. O PR 64 também reutiliza a tela de revisão e recebe a mudança.
