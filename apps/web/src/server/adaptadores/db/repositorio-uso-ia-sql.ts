import type { Tx } from '../../portas/executor-transacional';
import type { ContadorDeUsoRecente } from '../../portas/limite-de-taxa';
import type { DetalheDeUso, RepositorioUsoIa } from '../../portas/repositorio-uso-ia';
import { sqlDe } from './com-transacao-do-usuario';

export class RepositorioUsoIaSql implements RepositorioUsoIa, ContadorDeUsoRecente {
  async consentimentoVigente(tx: Tx, versao: string): Promise<boolean> {
    const linhas = await sqlDe(tx)`select 1 from app.consentimentos where versao_termo = ${versao} and revogado_em is null limit 1`;
    return linhas.length > 0;
  }

  async aceitarConsentimento(tx: Tx, versao: string): Promise<void> {
    await sqlDe(tx)`select app.registrar_consentimento(${versao})`;
  }

  async revogarConsentimento(tx: Tx): Promise<void> {
    await sqlDe(tx)`select app.revogar_consentimento()`;
  }

  async reservar(tx: Tx, mes: string, custoMax: number): Promise<boolean> {
    const [r] = await sqlDe(tx)<{ ok: boolean }[]>`select app.reservar_custo_ia(${mes}::date, ${custoMax}::bigint) as ok`;
    return r?.ok === true;
  }

  async usosNoUltimoMinuto(tx: Tx): Promise<number> {
    const [r] = await sqlDe(tx)<{ n: string }[]>`select count(*)::text as n from app.uso_ia where criado_em > now() - interval '1 minute'`;
    return Number(r?.n ?? 0);
  }

  async acertar(tx: Tx, mes: string, reservado: number, real: number, uso: DetalheDeUso): Promise<void> {
    const json = JSON.stringify({
      rota: uso.rota, modelo: uso.modelo, tokens_entrada: uso.tokensEntrada, tokens_saida: uso.tokensSaida,
      tokens_cache_escrita: uso.tokensCacheEscrita, tokens_cache_leitura: uso.tokensCacheLeitura,
    });
    await sqlDe(tx)`select app.acertar_custo_ia(${mes}::date, ${reservado}::bigint, ${real}::bigint, ${json}::text::jsonb)`;
  }
}
