# Página "em breve" com lista de espera

**Pedido (Jonatas, 2027-01-01):** a divulgação começou com o app grátis. Enquanto a cobrança está parada, quem chega deixa o e-mail numa lista e só entra com convite.

## Decisões

- **O bloqueio fica no banco.** O login fala direto com o Supabase Auth, então esconder o botão não bastaria. Um gatilho em `auth.users` (`app.guard_signup`) recusa conta nova sem convite. Foi preferido ao hook "Before User Created" porque vai na migração e é testado com pgTAP, sem depender de um ajuste no painel. Custo: o Auth responde um erro 500 genérico, que o app traduz pelo texto.
- **Uma chave só.** `app.signup_settings.invite_only` fecha o cadastro e troca a tela. Abrir para todos é mudar um valor, sem deploy.
- **Uma tabela só.** `app.waitlist` guarda e-mail, data e `invited_at`. Ninguém lê a tabela direto; só funções que conferem `app.admins`. A linha sai quando a conta é criada ou excluída.
- **Entrada pública.** `POST /api/waitlist` responde o mesmo para e-mail novo ou repetido, tem campo-armadilha para robôs e limite de 5 por minuto por endereço (em memória, por instância).
- **Convite.** `/invites` (link em Ajustes, só para quem está em `app.admins`) libera o acesso. O aviso sai pelo e-mail do próprio admin (`mailto:`), sem chave nova do Resend.
- **Endereço puro.** `dape.app` sem sessão abre `/onboarding`, não mais `/sign-in`.
- `/onboarding` saiu do cache do service worker, senão quem visitou antes veria a tela antiga.

## Fora do escopo

E-mail automático de convite, confirmação de e-mail na lista, contagem de quem convidou quem.
