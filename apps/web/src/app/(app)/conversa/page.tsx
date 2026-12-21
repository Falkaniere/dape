import { EnvioDeDocumento } from '@/componentes/documentos/envio-de-documento';
import { ConversaCliente } from '@/componentes/conversa/conversa-cliente';
import { dependenciasDoChat } from '@/server/composicao-chat';
import { obterConversa } from '@/server/casos-de-uso/ia/obter-conversa';
import { VERSAO_DO_TERMO, verificarConsentimento } from '@/server/casos-de-uso/ia/controle-de-uso';
import { lerConteudo } from '@/server/conteudo/ler-conteudo';
import { exigirSessao } from '@/server/sessao/dados-do-usuario';
import { Consentimento } from './consentimento';

export const dynamic = 'force-dynamic';

const TITULO = 'm-0 font-titulo text-[26px] font-bold';

export default async function Page() {
  const claims = await exigirSessao();
  const { chat } = dependenciasDoChat();
  const consentido = await chat.executor.comTransacaoDoUsuario(claims, (tx) => verificarConsentimento(chat.uso, tx));
  if (!consentido) {
    return (
      <main className="flex flex-1 flex-col gap-4 bg-ceu px-6 pt-14 pb-[104px] lg:mx-auto lg:w-full lg:max-w-2xl lg:pt-6 lg:pb-8">
        <h1 className={TITULO}>Conversa</h1>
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
    <main className="flex flex-1 flex-col bg-ceu pb-[72px] lg:mx-auto lg:w-full lg:max-w-2xl lg:pb-0">
      <h1 className={`${TITULO} px-6 pt-14 pb-3 lg:pt-6`}>Conversa</h1>
      <ConversaCliente mensagens={mensagens} meios={meios} anexo={<EnvioDeDocumento meios={meios} />} />
    </main>
  );
}
