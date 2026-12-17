import { createHash } from 'node:crypto';
import { centavos, gastoDiarioParaData, projetar } from '@dape/core';
import type { Centavos, Competencia, DataCivil, Projecao } from '@dape/core';
import type { Tx } from '../portas/executor-transacional';
import type { Relogio } from '../portas/relogio';
import type { RepositorioPreferencias } from '../portas/repositorio-preferencias';
import type { RepositorioSnapshot } from '../portas/repositorio-snapshot';

export interface DependenciasDoMapa {
  snapshot: RepositorioSnapshot;
  preferencias: RepositorioPreferencias;
  relogio: Relogio;
}

export interface ConsultaDoMapa {
  /** Modo A (`gasto`): gasto diário → mês de saída. Modo B (`data`): mês alvo → gasto diário. */
  modo: 'gasto' | 'data';
  gastoDiario: Centavos | null;
  alvo: Competencia | null;
  ifNoneMatch: string | null;
}

export type RespostaDoMapa =
  | { tipo: 'nao_modificado'; etag: string }
  | { tipo: 'ok'; etag: string; corpo: CorpoDoMapa };

export type CorpoDoMapa = {
  modo: 'gasto' | 'data';
  gastoDiario: Centavos | null;
  alvo: Competencia | null;
  alvoImpossivel: boolean;
  estrategiaSobra: 'avalanche' | 'ordem_manual';
  hoje: DataCivil;
  projecao: Projecao;
};

function etagDe(versao: number, parametros: unknown): string {
  const hash = createHash('sha256').update(JSON.stringify(parametros)).digest('hex').slice(0, 16);
  return `W/"${versao}-${hash}"`;
}

/**
 * `ETag = W/"<versao_dados>-<hash dos parâmetros>"`. Se o `If-None-Match` bate, responde "não modificado" SEM carregar
 * o snapshot nem rodar o core. Os parâmetros incluem preferências e "hoje", que também mudam o resultado.
 * Nada da projeção é gravado.
 */
export async function obterMapa(dep: DependenciasDoMapa, tx: Tx, c: ConsultaDoMapa): Promise<RespostaDoMapa> {
  const hoje = dep.relogio.hoje();
  const prefs = await dep.preferencias.carregar(tx);
  const gasto = c.gastoDiario ?? prefs.gastoDiario;
  const alvo = c.alvo ?? (prefs.dataAlvo === null ? null : (prefs.dataAlvo.slice(0, 7) as Competencia));
  const versao = await dep.snapshot.versaoDados(tx);
  const etag = etagDe(versao, { modo: c.modo, gasto, alvo, estrategia: prefs.estrategiaSobra, hoje });
  if (c.ifNoneMatch === etag) return { tipo: 'nao_modificado', etag };

  const { snapshot } = await dep.snapshot.carregar(tx);
  const base = { estrategiaSobra: prefs.estrategiaSobra };
  let gastoUsado: Centavos | null = gasto;
  let alvoImpossivel = false;
  if (c.modo === 'data' && alvo !== null) {
    const r = gastoDiarioParaData(snapshot, hoje, alvo, base);
    if (r.ok) {
      gastoUsado = r.valor;
      alvoImpossivel = r.valor === null;
    }
  }
  const projecao = projetar(snapshot, hoje, { ...base, gastoDiario: gastoUsado ?? centavos(0) });
  return {
    tipo: 'ok', etag,
    corpo: { modo: c.modo, gastoDiario: gastoUsado, alvo, alvoImpossivel, estrategiaSobra: prefs.estrategiaSobra, hoje, projecao },
  };
}
