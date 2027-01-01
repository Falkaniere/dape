# Deploy do dápé (Vercel + Supabase + Resend)

Passo a passo para colocar o app no ar. Tudo aqui é feito **por uma pessoa**, com as suas contas (tarefas T28 e T50 do plano). Nada neste documento guarda segredo: os valores reais ficam só nos painéis.

## 0. Antes de começar

- Contas: [Supabase](https://supabase.com), [Vercel](https://vercel.com), [Resend](https://resend.com) e [Anthropic Console](https://console.anthropic.com) (crédito mínimo de US$ 5).
- Um domínio próprio (recomendado, para o e-mail de login sair do seu domínio).
- O repositório `Falkaniere/dape` conectado à Vercel.

## 1. Supabase

1. Crie o projeto na região **South America (São Paulo)**. Guarde a senha do banco no seu gerenciador de senhas.
2. **Migrations.** Aplique, em ordem, `supabase/migrations/0001_*.sql`, `0002_*.sql`, `0003_*.sql` e de `0005_*.sql` a `0010_*.sql` (SQL Editor, ou `supabase db push`). Depois rode a suíte `pgTAP` contra o projeto de teste, nunca contra o de produção.
3. **Bucket de documentos.** Em Storage, crie o bucket **privado** `documents` e a policy abaixo (cada usuário só enxerga a própria pasta `{user_id}/`):

   ```sql
   create policy "owner_documents" on storage.objects for all to authenticated
     using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text)
     with check (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
   ```

4. **Auth.** Em Authentication → Providers, deixe só **Email** com código OTP de 6 dígitos (desligue "Confirm email" por link e "Secure password change"). Em Email Templates, o template "Magic Link"/"Confirm signup" deve mostrar `{{ .Token }}`. Confira se o projeto usa chaves JWT assimétricas (JWKS): se sim, deixe `SUPABASE_JWT_SECRET` em branco; se ainda usa o segredo legado, preencha-o.
5. **SMTP.** Em Authentication → SMTP Settings, use o SMTP do Resend (seção 3) para o e-mail de login não depender do limite do SMTP padrão do Supabase.
6. **Conexão criptografada.** Em Database → Settings → SSL Configuration, ligue "Enforce SSL on incoming connections". O app já exige a criptografia do lado dele (`createConnection`); isso recusa qualquer outro cliente sem ela.
7. **Backup.** O plano gratuito não tem backup diário. Passe para o Pro antes de abrir para outras pessoas. Ao ligar o backup, diga em `privacy.md` por quantos dias ele guarda dados já excluídos.
8. Copie: URL do projeto, chave pública (publishable), chave `service_role` e a string de conexão do pooler em **modo transação** (porta 6543).

## 2. Anthropic

Crie uma chave de API só para este app (`ANTHROPIC_API_KEY`) e defina um limite de gasto mensal no Console. O app ainda limita por usuário (padrão US$ 2/mês) e por minuto (10 mensagens).

## 3. Resend

Verifique o domínio (registros SPF/DKIM), crie uma chave de API e use-a como senha do SMTP no Supabase (host `smtp.resend.com`, porta 465, usuário `resend`).

## 4. Vercel

1. Importe o repositório e defina **Root Directory = `apps/web`** (é lá que ficam `vercel.json` e `next.config.ts`). Marque "Include source files outside of the Root Directory" (o app usa `packages/core`).
2. Região de funções: `gru1` (já em `vercel.json`).
3. Variáveis de ambiente (Production e Preview; modelo comentado em `.env.example`):

   | Variável | Onde vem | Exposta ao navegador? |
   |---|---|---|
   | `DATABASE_URL` | Supabase (pooler, porta 6543) | não |
   | `NEXT_PUBLIC_SUPABASE_URL` | Supabase | sim |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase | sim |
   | `SUPABASE_JWT_SECRET` | só se o projeto usa o segredo legado | não |
   | `SUPABASE_SERVICE_ROLE_KEY` | Supabase | **não, nunca** |
   | `ANTHROPIC_API_KEY` | Anthropic Console | **não, nunca** |
   | `CRON_SECRET` | `openssl rand -hex 32` | não |

   `NEXT_PUBLIC_SUPABASE_URL` precisa existir **no build**: ela estreita a CSP (`connect-src`) ao seu projeto. **Nunca** defina `DAPE_RELOGIO_FIXO` em produção.
4. **Cron.** `vercel.json` agenda `GET /api/tasks/purge` todo dia às 06:00 UTC. A Vercel envia `Authorization: Bearer $CRON_SECRET`. A rotina apaga os arquivos vencidos (24 h depois da decisão do lote ou 7 dias depois do envio) e aplica a retenção das tabelas (mensagens 90 dias, propostas vencidas, idempotência 30 dias, uso de IA 12 meses).
5. Faça o deploy. O build usa `output: 'standalone'`, que a Vercel ignora e a VPS futura aproveita (`node .next/standalone/apps/web/server.js`, copiando `public/` e `.next/static`).

## 5. Verificação depois do deploy

- [ ] `https://SEU-DOMINIO/sign-in` abre e o código de 6 dígitos chega por e-mail.
- [ ] Os cabeçalhos de segurança estão na resposta (`curl -sI https://SEU-DOMINIO/sign-in`): `Content-Security-Policy`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`.
- [ ] `/api/tasks/purge` sem o segredo responde 401; com `Authorization: Bearer $CRON_SECRET` responde 200.
- [ ] Um lançamento manual cria, aparece em Contas e desfaz.
- [ ] Aceitar o termo da IA e mandar "mercado 84,90" gera um cartão de proposta; "Está certo" muda o Mapa.
- [ ] Em Ajustes: baixar os dados (JSON e CSV) funciona; a exclusão de conta pede o código por e-mail (teste com uma conta descartável).
- [ ] `SUPABASE_SERVICE_ROLE_KEY` e `ANTHROPIC_API_KEY` não aparecem no código enviado ao navegador (`curl` no JS de `/_next/static` e busca pelos prefixos `sk-ant-` e `eyJ`).

## 6. Cadastro por convite e lista de espera

Aplique a migração `0010_waitlist.sql` **antes** do deploy do código que a usa. Ela não muda nada até a chave ser ligada. No SQL Editor:

```sql
-- Quem pode convidar (precisa já ter conta). Abre "Lista de espera" em Ajustes.
insert into app.admins select id from auth.users where email = 'SEU-E-MAIL' on conflict do nothing;
-- Fecha o cadastro e mostra a página "em breve". Para abrir para todo mundo, use false.
update app.signup_settings set invite_only = true;
```

Com a chave ligada, o banco recusa qualquer conta nova sem convite, mesmo que o pedido não venha do app. Quem já tem conta entra normalmente. Ao excluir a própria conta com a chave ligada, é preciso um convite novo para voltar, e quem convida precisa ser posto de novo em `app.admins`.

## 7. Depois do deploy (humano)

- T43: rodar a avaliação (`pnpm eval --rota texto --limite-usd 5 …`) e escolher modelo e effort.
- T47: processar uma fatura real do Itaú com senha e rodar a avaliação de documentos.
- T50: testers reais, medição de custo e conferir de novo o prazo de retenção da Anthropic citado em `privacy.md` e em `ai-terms-v2.md`.
