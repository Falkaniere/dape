import type { ClaimsUsuario, ExecutorTransacional } from '../portas/executor-transacional';
import type { ContadorDeUsoRecente, LimiteDeTaxa } from '../portas/limite-de-taxa';

export const MENSAGENS_POR_MINUTO = 10;
const UM_MINUTO_MS = 60_000;

/** Janela deslizante em memória (por instância): barra rajadas sem ir ao banco. */
export class JanelaDeslizante {
  private readonly instantes = new Map<string, number[]>();

  constructor(private readonly maximo: number, private readonly janelaMs: number = UM_MINUTO_MS) {}

  /** Registra a tentativa e diz se cabe. Tentativas barradas NÃO ocupam lugar na janela. */
  tentar(chave: string, agoraMs: number): boolean {
    const recentes = (this.instantes.get(chave) ?? []).filter((t) => agoraMs - t < this.janelaMs);
    if (recentes.length >= this.maximo) {
      this.instantes.set(chave, recentes);
      return false;
    }
    recentes.push(agoraMs);
    this.instantes.set(chave, recentes);
    return true;
  }
}

/**
 * Máximo de 10 mensagens por minuto por usuário: janela em memória (rápida, por instância) E contagem de `uso_ia` no
 * último minuto (vale entre instâncias). A 11ª mensagem no minuto é barrada.
 */
export function criarLimiteDeMensagens(dep: {
  executor: ExecutorTransacional;
  uso: ContadorDeUsoRecente;
  agoraMs?: () => number;
  maximo?: number;
}): LimiteDeTaxa {
  const maximo = dep.maximo ?? MENSAGENS_POR_MINUTO;
  const janela = new JanelaDeslizante(maximo);
  const agoraMs = dep.agoraMs ?? Date.now;
  return {
    async permitir(claims: ClaimsUsuario): Promise<boolean> {
      if (!janela.tentar(claims.sub, agoraMs())) return false;
      const noBanco = await dep.executor.comTransacaoDoUsuario(claims, (tx) => dep.uso.usosNoUltimoMinuto(tx));
      return noBanco < maximo;
    },
  };
}
