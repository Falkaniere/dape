import { mesmoNumero, numerosCanonicos } from '@dape/core';
import type { DataCivil, NumeroCanonico } from '@dape/core';

export interface FontesDeNumeros {
  toolResults: readonly string[];
  mensagensUsuario: readonly string[];
  nomesContas: readonly string[];
}

export type ResultadoDaVerificacao = { ok: true } | { ok: false; numeroSemFonte: NumeroCanonico };

/**
 * "A IA lê e explica; o código calcula": todo número do texto da IA precisa existir nas fontes (resultado de tool,
 * o que o usuário escreveu, nomes de contas) ou ser a data de hoje. Versão tolerante: compara valores canônicos,
 * não a grafia ("4.500" ≡ "R$ 4.500,00").
 */
export function verificarNumeros(textoIA: string, fontes: FontesDeNumeros, hoje: DataCivil): ResultadoDaVerificacao {
  const permitidos: NumeroCanonico[] = [
    { tipo: 'data', data: hoje },
    ...[...fontes.toolResults, ...fontes.mensagensUsuario, ...fontes.nomesContas].flatMap((t) => numerosCanonicos(t, hoje)),
  ];
  for (const numero of numerosCanonicos(textoIA, hoje)) {
    if (!permitidos.some((p) => mesmoNumero(numero, p))) return { ok: false, numeroSemFonte: numero };
  }
  return { ok: true };
}
