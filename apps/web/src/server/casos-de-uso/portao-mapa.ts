import { z } from 'zod';
import { centavos, competencia } from '@dape/core';
import { obterUsuarioDaRequisicao } from './obter-usuario-da-requisicao';
import type { CredenciaisDaRequisicao } from './obter-usuario-da-requisicao';
import type { RespostaHttp } from './cadastros/tratar-cadastro';
import { obterMapa } from './obter-mapa';
import type { DependenciasDoMapa } from './obter-mapa';
import type { ExecutorTransacional } from '../portas/executor-transacional';
import type { VerificadorSessao } from '../portas/verificador-sessao';

export interface DependenciasDoPortaoDoMapa extends DependenciasDoMapa {
  executor: ExecutorTransacional;
  verificador: VerificadorSessao;
}

export type RespostaDoPortaoDoMapa = RespostaHttp & { etag?: string };

const SEM_SESSAO: RespostaHttp = { status: 401, corpo: { erro: { campo: 'sessao', mensagem: 'Entre de novo para continuar.' } } };

/** GET /api/mapa?gastoDiario=<centavos>&modo=gasto|data&alvo=aaaa-mm */
export async function tratarMapa(
  dep: DependenciasDoPortaoDoMapa,
  req: { query: URLSearchParams; credenciais: CredenciaisDaRequisicao; ifNoneMatch: string | null },
): Promise<RespostaDoPortaoDoMapa> {
  const claims = await obterUsuarioDaRequisicao(req.credenciais, dep.verificador);
  if (claims === null) return SEM_SESSAO;

  const esquema = z.object({
    modo: z.enum(['gasto', 'data']).default('gasto'),
    gastoDiario: z.coerce.number().int().min(0).max(10_000_000).optional(),
    alvo: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
  });
  const q = esquema.safeParse(Object.fromEntries(req.query));
  if (!q.success) return { status: 422, corpo: { erro: { campo: String(q.error.issues[0]?.path[0] ?? 'consulta'), mensagem: 'Confira os parâmetros do Mapa.' } } };

  const r = await dep.executor.comTransacaoDoUsuario(claims, (tx) =>
    obterMapa(dep, tx, {
      modo: q.data.modo,
      gastoDiario: q.data.gastoDiario === undefined ? null : centavos(q.data.gastoDiario),
      alvo: q.data.alvo === undefined ? null : competencia(q.data.alvo),
      ifNoneMatch: req.ifNoneMatch,
    }),
  );
  if (r.tipo === 'nao_modificado') return { status: 304, corpo: null, etag: r.etag };
  return { status: 200, corpo: r.corpo, etag: r.etag };
}

