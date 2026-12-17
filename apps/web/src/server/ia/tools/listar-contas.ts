import type { Tx } from '../../portas/executor-transacional';
import type { LeitorDeSnapshot } from '../../portas/repositorio-snapshot';
import { erroDeEntrada, esquemaListarContas, resultadoOk } from './definicoes';
import type { ResultadoTool } from './definicoes';

/** Dados cadastrais apenas. Saldos e valores de movimento nunca saem daqui. */
export async function listarContas(dep: { snapshot: LeitorDeSnapshot }, tx: Tx, entradaBruta: unknown): Promise<ResultadoTool> {
  const entrada = esquemaListarContas.safeParse(entradaBruta);
  if (!entrada.success) return erroDeEntrada('listar_contas');
  const { snapshot: s } = await dep.snapshot.carregar(tx);
  const quer = (t: string): boolean => entrada.data.tipo === 'todas' || entrada.data.tipo === t;
  return resultadoOk({
    ...(quer('contas') && { contas: s.contas.map((c) => ({ id: c.id, nome: c.nome, tipo: c.tipo })) }),
    ...(quer('cartoes') && {
      cartoes: s.cartoes.map((c) => ({ id: c.id, nome: c.nome, dia_fechamento: c.diaFechamento, dia_vencimento: c.diaVencimento })),
    }),
    ...(quer('compromissos') && {
      compromissos: s.compromissos.map((c) => ({ id: c.id, descricao: c.descricao, recorrencia: c.recorrencia, dia_vencimento: c.diaVencimento })),
    }),
    ...(quer('dividas') && { dividas: s.dividas.filter((d) => d.quitadaEm === null).map((d) => ({ id: d.id, descricao: d.descricao })) }),
    ...(quer('rendas') && { rendas: s.rendas.map((r) => ({ id: r.id, tipo: r.tipo, dia: r.dia })) }),
  });
}
