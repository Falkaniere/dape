import { CartaoProposta } from './cartao-proposta';
import type { DadosDoCartao } from './cartao-proposta';

export interface MensagemDaTela {
  id: string;
  papel: 'usuario' | 'assistente' | 'sistema';
  texto: string;
  cartoes: (DadosDoCartao & { mensagemId: string })[];
}

const BALAO = 'm-0 px-4 py-3 text-base leading-[1.4] whitespace-pre-wrap';
const DA_PESSOA = `${BALAO} max-w-[270px] rounded-[18px_18px_4px_18px] bg-ameixa text-white`;
const DO_APP = `${BALAO} max-w-[300px] rounded-[4px_18px_18px_18px] bg-white text-ameixa`;

/** Mensagens como TEXTO PURO (o React escapa). O cartão fica sob a mensagem do usuário que o originou. */
export function ListaMensagens({ mensagens, aoMudar, enviar }: { mensagens: readonly MensagemDaTela[]; aoMudar?: () => void; enviar?: typeof fetch }) {
  if (mensagens.length === 0) {
    return <p className={`${DO_APP} self-start`}>Escreva o que aconteceu, como “mercado 84,90”, e eu preparo o lançamento para você conferir.</p>;
  }
  return (
    <ol className="m-0 flex list-none flex-col gap-2.5 p-0" aria-label="Conversa">
      {mensagens.map((m) => (
        <li key={m.id} className={`flex flex-col gap-2.5 ${m.papel === 'usuario' ? 'items-end' : 'items-start'}`}>
          <p className={m.papel === 'usuario' ? DA_PESSOA : DO_APP}>{m.texto}</p>
          {m.cartoes.map((c) => <CartaoProposta key={c.id} cartao={c} {...(aoMudar ? { aoMudar } : {})} {...(enviar ? { enviar } : {})} />)}
        </li>
      ))}
    </ol>
  );
}
