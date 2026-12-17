import { dataCivil } from '@dape/core';
import type { Tx } from '@/server/portas/executor-transacional';
import type { InsercaoCadastro, RepositorioCadastros } from '@/server/portas/repositorio-cadastros';
import type { RegistroIdempotencia, RepositorioOperacao } from '@/server/portas/repositorio-operacao';
import type { DependenciasDeCadastro } from '@/server/casos-de-uso/cadastros/dependencias';
import type { DependenciasDoPortao } from '@/server/casos-de-uso/cadastros/tratar-cadastro';

export const TX = {} as Tx;
export const USUARIO = '11111111-1111-4111-8111-111111111111';

export function repoFalso(existentes: string[] = []) {
  const linhas: InsercaoCadastro[] = [];
  const arquivados: string[] = [];
  const repo: RepositorioCadastros = {
    inserir: async (_tx, l) => void linhas.push(l),
    arquivar: async (_tx, _alvo, id) => (existentes.includes(id) ? (arquivados.push(id), true) : false),
  };
  return { repo, linhas, arquivados };
}

export function depFalsa(existentes: string[] = []) {
  const { repo, linhas, arquivados } = repoFalso(existentes);
  let n = 0;
  const dep: DependenciasDeCadastro = {
    repo,
    relogio: { hoje: () => dataCivil('2027-01-05'), agora: () => new Date('2027-01-05T12:00:00Z') },
    ids: () => `id-${++n}`,
  };
  return { dep, linhas, arquivados };
}

export function portaoFalso(existentes: string[] = []) {
  const base = depFalsa(existentes);
  const idempotencias = new Map<string, RegistroIdempotencia>();
  const eventos: [string, string, string | null][] = [];
  const operacao: RepositorioOperacao = {
    buscarIdempotencia: async (_tx, chave) => idempotencias.get(chave) ?? null,
    registrarIdempotencia: async (_tx, chave, _rota, status, recursoId) => void idempotencias.set(chave, { status, recursoId }),
    registrarEvento: async (_tx, acao, entidade, id) => void eventos.push([acao, entidade, id]),
  };
  const chamadasDoExecutor: { sub: string; escrita: boolean | undefined }[] = [];
  const dep: DependenciasDoPortao = {
    ...base.dep,
    operacao,
    verificador: { verificar: async (t) => { if (t !== 'bom') throw new Error('x'); return { sub: USUARIO, role: 'authenticated' as const }; } },
    executor: { comTransacaoDoUsuario: async (claims, fn, opcoes) => { chamadasDoExecutor.push({ sub: claims.sub, escrita: opcoes?.escrita }); return fn(TX); } },
  };
  return { dep, linhas: base.linhas, eventos, idempotencias, chamadasDoExecutor };
}
