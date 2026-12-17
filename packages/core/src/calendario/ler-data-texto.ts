import { competencia, dataCivil } from '../tipos/marcas.js';
import type { Competencia, DataCivil } from '../tipos/marcas.js';
import { falha, ok } from '../tipos/resultado.js';
import type { Resultado } from '../tipos/resultado.js';
import { competenciaDe, compararDatas, diasNoMes, somarDias, somarMeses } from './datas.js';

type Preferencia = 'passado' | 'futuro';
type ErroData = 'invalido' | 'ambiguo';

const RELATIVAS: Readonly<Record<string, number>> = { hoje: 0, ontem: -1, anteontem: -2, amanha: 1, amanhã: 1 };
const DIA_MES = /^(\d{1,2})\/(\d{1,2})$/;
const DIA_MES_ANO = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/;
const DIA_N = /^dia\s+(\d{1,2})$/;
const ANOS_DE_BUSCA = 8; // cobre a lacuna entre anos bissextos (29/02)
const MESES_DE_BUSCA = 12;

function pad(n: number, largura: number): string {
  return String(n).padStart(largura, '0');
}

/** Devolve a data se (ano, mes, dia) existe no calendário; senão null. */
function montar(ano: number, mes: number, dia: number): DataCivil | null {
  if (mes < 1 || mes > 12 || dia < 1) return null;
  const comp = competencia(`${pad(ano, 4)}-${pad(mes, 2)}`);
  if (dia > diasNoMes(comp)) return null;
  return dataCivil(`${comp}-${pad(dia, 2)}`);
}

function atende(d: DataCivil, hoje: DataCivil, preferencia: Preferencia): boolean {
  const c = compararDatas(d, hoje);
  return preferencia === 'passado' ? c <= 0 : c >= 0;
}

/** dd/mm sem ano: a ocorrência mais próxima na direção da preferência, contando hoje. */
function semAno(dia: number, mes: number, hoje: DataCivil, preferencia: Preferencia): DataCivil | null {
  const anoHoje = Number(hoje.slice(0, 4));
  const passo = preferencia === 'passado' ? -1 : 1;
  for (let i = 0; i <= ANOS_DE_BUSCA; i++) {
    const d = montar(anoHoje + i * passo, mes, dia);
    if (d !== null && atende(d, hoje, preferencia)) return d;
  }
  return null;
}

/** "dia d": o mês corrente ou os vizinhos na direção da preferência, pulando meses sem esse dia. */
function diaDoMes(dia: number, hoje: DataCivil, preferencia: Preferencia): DataCivil | null {
  const passo = preferencia === 'passado' ? -1 : 1;
  const base: Competencia = competenciaDe(hoje);
  for (let i = 0; i <= MESES_DE_BUSCA; i++) {
    const c = somarMeses(base, i * passo);
    const d = montar(Number(c.slice(0, 4)), Number(c.slice(5, 7)), dia);
    if (d !== null && atende(d, hoje, preferencia)) return d;
  }
  return null;
}

function resolver(d: DataCivil | null): Resultado<DataCivil, ErroData> {
  return d === null ? falha('invalido') : ok(d);
}

export function lerDataTexto(texto: string, hoje: DataCivil, preferencia: Preferencia): Resultado<DataCivil, ErroData> {
  const t = texto.trim().toLowerCase();
  if (t === '') return falha('invalido');

  const deslocamento = RELATIVAS[t];
  if (deslocamento !== undefined) return ok(somarDias(hoje, deslocamento));

  const comAno = DIA_MES_ANO.exec(t);
  if (comAno) {
    const ano = comAno[3] as string;
    return resolver(montar(ano.length === 2 ? 2000 + Number(ano) : Number(ano), Number(comAno[2]), Number(comAno[1])));
  }

  const diaMes = DIA_MES.exec(t);
  if (diaMes) return resolver(semAno(Number(diaMes[1]), Number(diaMes[2]), hoje, preferencia));

  const diaN = DIA_N.exec(t);
  if (diaN) return resolver(diaDoMes(Number(diaN[1]), hoje, preferencia));

  if (/^\d+$/.test(t)) return falha('ambiguo');
  return falha('invalido');
}
