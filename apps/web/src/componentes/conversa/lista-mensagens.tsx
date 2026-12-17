import { CartaoProposta } from './cartao-proposta';
import type { DadosDoCartao } from './cartao-proposta';

export interface MensagemDaTela {
  id: string;
  papel: 'usuario' | 'assistente' | 'sistema';
  texto: string;
  cartoes: (DadosDoCartao & { mensagemId: string })[];
}

/** Mensagens como TEXTO PURO (o React escapa). O cartão fica sob a mensagem do usuário que o originou. */
export function ListaMensagens({ mensagens, aoMudar, enviar }: { mensagens: readonly MensagemDaTela[]; aoMudar?: () => void; enviar?: typeof fetch }) {
  if (mensagens.length === 0) {
    return <p className="text-[var(--cor-texto-2)]">Escreva o que aconteceu, como “mercado 84,90”, e eu preparo o lançamento para você conferir.</p>;
  }
  return (
    <ol className="flex flex-col gap-3" aria-label="Conversa">
      {mensagens.map((m) => (
        <li key={m.id} className={`flex flex-col gap-2 ${m.papel === 'usuario' ? 'items-end' : 'items-start'}`}>
          <p className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2 ${m.papel === 'usuario' ? 'bg-[var(--cor-destaque)]' : 'bg-white shadow-sm'}`}>{m.texto}</p>
          {m.cartoes.map((c) => <CartaoProposta key={c.id} cartao={c} {...(aoMudar ? { aoMudar } : {})} {...(enviar ? { enviar } : {})} />)}
        </li>
      ))}
    </ol>
  );
}
