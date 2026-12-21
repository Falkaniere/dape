import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatBrl, cents } from '@dape/core';
import { textToPdf } from './minimal-pdf';

export type Layout = 'itau' | 'nubank' | 'generic';
export interface SyntheticStatement {
  name: string;
  layout: Layout;
  linesPdf: string[];
  expected: { totalCents: number; dueDate: string; lines: { date: string; description: string; cents: number }[] };
}

const MERCHANTS = ['SUPERMERCADO ALFA', 'POSTO BETA', 'FARMACIA GAMA', 'RESTAURANTE DELTA', 'APP DE TRANSPORTE', 'STREAMING EPSILON', 'LIVRARIA ZETA', 'PADARIA ETA'];

/** Congruential generator: deterministic, no Math.random, so the same PDFs on every run. */
function sequence(seed: number): () => number {
  let x = seed;
  return () => {
    x = (x * 1103515245 + 12345) % 2147483648;
    return x;
  };
}

const dd = (n: number): string => String(n).padStart(2, '0');
const brl = (c: number): string => formatBrl(cents(c)).replace('R$ ', '');

export function generateStatement(layout: Layout, index: number): SyntheticStatement {
  const next = sequence(1000 * (index + 1) + layout.length);
  const month = 1 + (index % 12);
  const lines = Array.from({ length: 6 + (index % 4) }, (_, i) => ({
    date: `${dd(1 + ((next() % 27) | 0))}/${dd(month)}`,
    description: MERCHANTS[(next() + i) % MERCHANTS.length] as string,
    cents: 500 + (next() % 30000),
  }));
  const total = lines.reduce((s, l) => s + l.cents, 0);
  const dueDate = `10/${dd((month % 12) + 1)}/2027`;
  const name = `${layout}-${dd(index + 1)}`;
  const header: Record<Layout, string[]> = {
    itau: ['ITAU - FATURA DO CARTAO', `Vencimento: ${dueDate}`, `Total desta fatura: R$ ${brl(total)}`, 'DATA   ESTABELECIMENTO   VALOR'],
    nubank: ['Nu - Fatura do cartao', `Data de vencimento ${dueDate}`, `Valor total R$ ${brl(total)}`, 'Transacoes'],
    generic: ['EXTRATO DE CARTAO', `Venc. ${dueDate}`, `TOTAL R$ ${brl(total)}`, ''],
  };
  const body = lines.map((l) => (layout === 'nubank' ? `${l.date} ${l.description} R$ ${brl(l.cents)}` : `${l.date}  ${l.description}  ${brl(l.cents)}`));
  return { name, layout, linesPdf: [...header[layout], ...body], expected: { totalCents: total, dueDate, lines } };
}

export function generateAll(byLayout = 3): SyntheticStatement[] {
  return (['itau', 'nubank', 'generic'] as const).flatMap((layout) => Array.from({ length: byLayout }, (_, i) => generateStatement(layout, i)));
}

if (process.argv[1]?.endsWith('generate-statements.ts')) {
  const folder = join(dirname(fileURLToPath(import.meta.url)), 'cases', 'documents', 'synthetic');
  mkdirSync(folder, { recursive: true });
  for (const f of generateAll()) {
    writeFileSync(join(folder, `${f.name}.pdf`), textToPdf(f.linesPdf));
    writeFileSync(join(folder, `${f.name}.esperado.json`), `${JSON.stringify(f.expected, null, 2)}\n`);
  }
  process.stdout.write(`Faturas sintéticas geradas em ${folder}\n`);
}
