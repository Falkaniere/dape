/**
 * Tipos com marca (branded) do domínio. Único arquivo autorizado a fazer `as Centavos` etc.:
 * todo o resto do código passa pelos construtores abaixo.
 */
declare const marca: unique symbol;
type Marca<T, M extends string> = T & { readonly [marca]: M };

/** Inteiro seguro, em centavos. Pode ser negativo em saldos. */
export type Centavos = Marca<number, 'Centavos'>;
/** Taxa ao mês em partes por milhão: inteiro >= 0 (14,5% a.m. = 145000). */
export type Ppm = Marca<number, 'Ppm'>;
/** Data civil 'YYYY-MM-DD' válida. */
export type DataCivil = Marca<string, 'DataCivil'>;
/** Competência 'YYYY-MM'. */
export type Competencia = Marca<string, 'Competencia'>;

export function centavos(n: number): Centavos {
  if (!Number.isSafeInteger(n)) throw new Error(`Centavos inválido: ${String(n)}`);
  return n as Centavos;
}

export function ppm(n: number): Ppm {
  if (!Number.isSafeInteger(n) || n < 0) throw new Error(`Ppm inválido: ${String(n)}`);
  return n as Ppm;
}

const FORMATO_DATA = /^(\d{4})-(\d{2})-(\d{2})$/;
const FORMATO_COMPETENCIA = /^(\d{4})-(\d{2})$/;

function ehBissexto(ano: number): boolean {
  return (ano % 4 === 0 && ano % 100 !== 0) || ano % 400 === 0;
}

function diasDoMes(ano: number, mes: number): number {
  if (mes === 2) return ehBissexto(ano) ? 29 : 28;
  return [4, 6, 9, 11].includes(mes) ? 30 : 31;
}

export function dataCivil(s: string): DataCivil {
  const m = FORMATO_DATA.exec(s);
  if (!m) throw new Error(`DataCivil inválida: ${s}`);
  const [ano, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mes < 1 || mes > 12 || dia < 1 || dia > diasDoMes(ano, mes)) {
    throw new Error(`DataCivil inválida: ${s}`);
  }
  return s as DataCivil;
}

export function competencia(s: string): Competencia {
  const m = FORMATO_COMPETENCIA.exec(s);
  const mes = Number(m?.[2]);
  if (!m || mes < 1 || mes > 12) throw new Error(`Competencia inválida: ${s}`);
  return s as Competencia;
}

export const ZERO: Centavos = 0 as Centavos;

export function somar(...valores: Centavos[]): Centavos {
  let total = 0;
  for (const v of valores) {
    total += v;
    if (!Number.isSafeInteger(total)) throw new Error('Soma fora do intervalo seguro');
  }
  return centavos(total);
}

export function subtrair(a: Centavos, b: Centavos): Centavos {
  return centavos(a - b);
}

export function multiplicar(a: Centavos, fator: number): Centavos {
  if (!Number.isInteger(fator)) throw new Error(`Fator deve ser inteiro: ${String(fator)}`);
  return centavos(a * fator);
}
