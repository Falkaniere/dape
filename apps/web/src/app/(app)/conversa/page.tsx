import { EnvioDeDocumento } from '@/componentes/documentos/envio-de-documento';
import { ConversaCliente } from '@/componentes/conversa/conversa-cliente';
import { dependenciasDoChat } from '@/server/composicao-chat';
import { obterConversa } from '@/server/casos-de-uso/ia/obter-conversa';
import { VERSAO_DO_TERMO, verificarConsentimento } from '@/server/casos-de-uso/ia/controle-de-uso';
import { lerConteudo } from '@/server/conteudo/ler-conteudo';
import { exigirSessao } from '@/server/sessao/dados-do-usuario';
import { Consentimento } from './consentimento';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const claims = await exigirSessao();
  const { chat } = dependenciasDoChat();
  const consentido = await chat.executor.comTransacaoDoUsuario(claims, (tx) => verificarConsentimento(chat.uso, tx));
  if (!consentido) {
    return (
      <main className="flex flex-col gap-6 p-6">
        <h1 className="font-titulo text-2xl font-bold">Conversa</h1>
        <Consentimento termo={lerConteudo('termo-ia-v1')} versao={VERSAO_DO_TERMO} />
      </main>
    );
  }
  const { mensagens, meios } = await chat.executor.comTransacaoDoUsuario(
    claims,
    (tx) => obterConversa({ conversas: chat.conversas, snapshot: chat.tools.mapa.snapshot }, tx, chat.ids()),
    { escrita: true },
  );
  return (
    <main className="flex flex-col gap-6 p-6">
      <h1 className="font-titulo text-2xl font-bold">Conversa</h1>
      <ConversaCliente mensagens={mensagens} meios={meios} />
      <section aria-label="Enviar foto ou PDF" className="flex flex-col gap-3">
        <EnvioDeDocumento meios={meios} />
      </section>
    </main>
  );
}
