import type { Tx } from '../../portas/executor-transacional';
import type { RepositorioConversas } from '../../portas/repositorio-conversas';
import type { LeitorDeSnapshot } from '../../portas/repositorio-snapshot';
import { cartaoDaProposta } from './cartao-da-proposta';
import type { CartaoDaProposta } from './cartao-da-proposta';

export const MENSAGENS_NA_TELA = 50;

export interface MensagemDaConversa {
  id: string;
  papel: 'usuario' | 'assistente' | 'sistema';
  texto: string;
  cartoes: CartaoDaProposta[];
}

/** Mensagens recentes com os cartões das propostas, lidos do banco. Sem conversa ainda → lista vazia. */
export async function obterConversa(
  dep: { conversas: RepositorioConversas; snapshot: LeitorDeSnapshot },
  tx: Tx,
  novoId: string,
): Promise<{ mensagens: MensagemDaConversa[]; meios: { id: string; nome: string; tipo: 'conta' | 'cartao' }[] }> {
  const { snapshot } = await dep.snapshot.carregar(tx);
  const meios = [
    ...snapshot.contas.map((c) => ({ id: c.id, nome: c.nome, tipo: 'conta' as const })),
    ...snapshot.cartoes.map((c) => ({ id: c.id, nome: c.nome, tipo: 'cartao' as const })),
  ];
  const conversaId = await dep.conversas.conversaAtual(tx, novoId);
  const mensagens = await dep.conversas.ultimas(tx, conversaId, MENSAGENS_NA_TELA);
  const propostas = await dep.conversas.propostasDasMensagens(tx, mensagens.map((m) => m.id));
  const nomes = new Map(meios.map((m) => [m.id, m.nome]));
  const cartoes = propostas.flatMap((p) => cartaoDaProposta(p, nomes) ?? []);
  return { meios, mensagens: mensagens.map((m) => ({ ...m, cartoes: cartoes.filter((c) => c.mensagemId === m.id) })) };
}
