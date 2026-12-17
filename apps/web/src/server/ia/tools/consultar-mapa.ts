import { competenciaDe, formatarBR, lerDataTexto, mesPorExtenso, resumoProjecao } from '@dape/core';
import type { Competencia, DataCivil } from '@dape/core';
import { obterMapa } from '../../casos-de-uso/obter-mapa';
import type { DependenciasDoMapa } from '../../casos-de-uso/obter-mapa';
import type { Tx } from '../../portas/executor-transacional';
import { erroDeEntrada, esquemaConsultarMapa, resultadoOk } from './definicoes';
import type { ResultadoTool } from './definicoes';

const erro = (conteudo: string): ResultadoTool => ({ erro: true, conteudo });

const ISO_MES = /^(\d{4})-(0[1-9]|1[0-2])(?:-\d{2})?$/;
const MES_ANO = /^(0?[1-9]|1[0-2])\/(\d{4})$/;

/** Aceita "2027-02", "2027-02-15", "02/2027" ou uma data que o core entenda (ex.: "15/02/2027"). */
function lerCompetencia(texto: string | null, hoje: DataCivil): Competencia | null {
  if (texto === null) return null;
  const t = texto.trim();
  const iso = ISO_MES.exec(t);
  if (iso) return `${iso[1]}-${iso[2]}` as Competencia;
  const mesAno = MES_ANO.exec(t);
  if (mesAno) return `${mesAno[2]}-${(mesAno[1] as string).padStart(2, '0')}` as Competencia;
  const data = lerDataTexto(t, hoje, 'futuro');
  return data.ok ? competenciaDe(data.valor) : null;
}

/** Lê o mapa pelo caso de uso `obterMapa` e devolve frases prontas do core. Nada é gravado e nada é recalculado aqui. */
export async function consultarMapa(dep: DependenciasDoMapa, tx: Tx, entradaBruta: unknown): Promise<ResultadoTool> {
  const entrada = esquemaConsultarMapa.safeParse(entradaBruta);
  if (!entrada.success) return erroDeEntrada('consultar_mapa');
  const { pergunta, competencia_texto, data_alvo_texto } = entrada.data;

  if (pergunta === 'gasto_para_data') {
    if (data_alvo_texto === null) return erro('Pergunte ao usuário até quando ele quer sair do buraco e chame de novo com data_alvo_texto.');
    const hoje = dep.relogio.hoje();
    const alvoLido = lerCompetencia(data_alvo_texto, hoje);
    if (alvoLido === null) return erro('Não entendi a data alvo. Peça ao usuário o mês e o ano, como 12/2027.');
    const r = await obterMapa(dep, tx, { modo: 'data', gastoDiario: null, alvo: alvoLido, ifNoneMatch: null });
    if (r.tipo !== 'ok') return erro('Mapa indisponível agora.');
    if (r.corpo.projecao.tipo === 'incompleta') return resultadoOk(resumoProjecao(r.corpo.projecao, r.corpo.hoje).texto);
    const alvo = r.corpo.alvo;
    if (alvo === null) return erro('Data alvo fora do alcance.');
    if (r.corpo.alvoImpossivel || r.corpo.gastoDiario === null) {
      return resultadoOk(`Mesmo sem gastar nada por dia, não dá para sair até ${mesPorExtenso(alvo)}.`);
    }
    return resultadoOk(`Para sair em ${mesPorExtenso(alvo)}, gaste no máximo ${formatarBR(r.corpo.gastoDiario)} por dia.`);
  }

  const r = await obterMapa(dep, tx, { modo: 'gasto', gastoDiario: null, alvo: null, ifNoneMatch: null });
  if (r.tipo !== 'ok') return erro('Mapa indisponível agora.');
  const { projecao, hoje } = r.corpo;
  if (projecao.tipo === 'incompleta') return resultadoOk(resumoProjecao(projecao, hoje).texto);

  switch (pergunta) {
    case 'resumo':
    case 'mes_saida':
      return resultadoOk(resumoProjecao(projecao, hoje).texto);
    case 'gasto_diario':
      if (r.corpo.gastoDiario === null) return erro('O gasto diário ainda não foi definido no mapa.');
      return resultadoOk(`O gasto diário usado no mapa é ${formatarBR(r.corpo.gastoDiario)}.`);
    case 'caixa_do_mes': {
      const alvo = lerCompetencia(competencia_texto, hoje);
      if (alvo === null) return erro('Preciso do mês. Peça ao usuário e chame de novo com competencia_texto, como 03/2027.');
      const degrau = projecao.degraus.find((d) => d.competencia === alvo);
      if (!degrau) return erro('Esse mês está fora do período calculado.');
      return resultadoOk(`No fim de ${mesPorExtenso(alvo)}, o caixa é ${formatarBR(degrau.caixaFimMes)} e a posição é ${formatarBR(degrau.posicaoFimMes)}.`);
    }
    case 'dividas': {
      const primeiro = projecao.degraus[0];
      if (!primeiro) return resultadoOk('Não há meses calculados.');
      return resultadoOk(
        `Em ${mesPorExtenso(primeiro.competencia)}, vão ${formatarBR(primeiro.pagamentosDivida)} para dívidas, dos quais ${formatarBR(primeiro.jurosDivida)} são juros.`,
      );
    }
  }
}
