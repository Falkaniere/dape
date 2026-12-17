import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatarBR, centavos } from '@dape/core';
import { pdfDeTexto } from './pdf-minimo';

export type Layout = 'itau' | 'nubank' | 'generico';
export interface FaturaSintetica {
  nome: string;
  layout: Layout;
  linhasDoPdf: string[];
  esperado: { totalCentavos: number; vencimento: string; linhas: { data: string; descricao: string; centavos: number }[] };
}

const ESTABELECIMENTOS = ['SUPERMERCADO ALFA', 'POSTO BETA', 'FARMACIA GAMA', 'RESTAURANTE DELTA', 'APP DE TRANSPORTE', 'STREAMING EPSILON', 'LIVRARIA ZETA', 'PADARIA ETA'];

/** Gerador congruencial: determinístico, sem Math.random, para os mesmos PDFs a cada execução. */
function sequencia(semente: number): () => number {
  let x = semente;
  return () => {
    x = (x * 1103515245 + 12345) % 2147483648;
    return x;
  };
}

const dd = (n: number): string => String(n).padStart(2, '0');
const brl = (c: number): string => formatarBR(centavos(c)).replace('R$ ', '');

export function gerarFatura(layout: Layout, indice: number): FaturaSintetica {
  const prox = sequencia(1000 * (indice + 1) + layout.length);
  const mes = 1 + (indice % 12);
  const linhas = Array.from({ length: 6 + (indice % 4) }, (_, i) => ({
    data: `${dd(1 + ((prox() % 27) | 0))}/${dd(mes)}`,
    descricao: ESTABELECIMENTOS[(prox() + i) % ESTABELECIMENTOS.length] as string,
    centavos: 500 + (prox() % 30000),
  }));
  const total = linhas.reduce((s, l) => s + l.centavos, 0);
  const vencimento = `10/${dd((mes % 12) + 1)}/2027`;
  const nome = `${layout}-${dd(indice + 1)}`;
  const cabecalho: Record<Layout, string[]> = {
    itau: ['ITAU - FATURA DO CARTAO', `Vencimento: ${vencimento}`, `Total desta fatura: R$ ${brl(total)}`, 'DATA   ESTABELECIMENTO   VALOR'],
    nubank: ['Nu - Fatura do cartao', `Data de vencimento ${vencimento}`, `Valor total R$ ${brl(total)}`, 'Transacoes'],
    generico: ['EXTRATO DE CARTAO', `Venc. ${vencimento}`, `TOTAL R$ ${brl(total)}`, ''],
  };
  const corpo = linhas.map((l) => (layout === 'nubank' ? `${l.data} ${l.descricao} R$ ${brl(l.centavos)}` : `${l.data}  ${l.descricao}  ${brl(l.centavos)}`));
  return { nome, layout, linhasDoPdf: [...cabecalho[layout], ...corpo], esperado: { totalCentavos: total, vencimento, linhas } };
}

export function gerarTodas(porLayout = 3): FaturaSintetica[] {
  return (['itau', 'nubank', 'generico'] as const).flatMap((layout) => Array.from({ length: porLayout }, (_, i) => gerarFatura(layout, i)));
}

if (process.argv[1]?.endsWith('gerar-faturas.ts')) {
  const pasta = join(dirname(fileURLToPath(import.meta.url)), 'casos', 'documentos', 'sinteticos');
  mkdirSync(pasta, { recursive: true });
  for (const f of gerarTodas()) {
    writeFileSync(join(pasta, `${f.nome}.pdf`), pdfDeTexto(f.linhasDoPdf));
    writeFileSync(join(pasta, `${f.nome}.esperado.json`), `${JSON.stringify(f.esperado, null, 2)}\n`);
  }
  process.stdout.write(`Faturas sintéticas geradas em ${pasta}\n`);
}
