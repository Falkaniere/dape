import { readFileSync, writeFileSync } from 'node:fs';
import { dateCivil, addDays } from '@dape/core';

/**
 * Local anonymization of statements and invoices in text (spec §5): swaps names and merchants, shifts the dates by a fixed
 * number of days and keeps values and structure. Runs only on the author's machine; the output never goes to git.
 */

export interface AnonymizationOptions {
  /** Names of people (and variations) to swap for "Pessoa N". */
  names: readonly string[];
  offsetDays: number;
  /** Year used for dates written as dd/mm, only for the shift calculation. */
  referenceYear: number;
}

const LINE_DEFAULT = /^(\s*)(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)(\s+)(.+?)(\s+-?\s*(?:R\$\s*)?-?\d[\d.]*,\d{2}\s*[CD]?)\s*$/;
const DATE_COMPLETE = /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g;
const DATE_SHORT = /(?<![\d/])(\d{1,2})\/(\d{1,2})(?![\d/])/g;
const DATE_ISO = /\b(\d{4})-(\d{2})-(\d{2})\b/g;
const CPF = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g;
const CNPJ = /\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const Phone = /\(?\b\d{2}\)?\s?9?\d{4}-?\d{4}\b/g;

const pad = (n: number): string => String(n).padStart(2, '0');

function shift(year: number, month: number, day: number, days: number): { year: number; month: number; day: number } | null {
  try {
    const newValue = addDays(dateCivil(`${year}-${pad(month)}-${pad(day)}`), days);
    return { year: Number(newValue.slice(0, 4)), month: Number(newValue.slice(5, 7)), day: Number(newValue.slice(8, 10)) };
  } catch {
    return null;
  }
}

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function anonymize(text: string, options: AnonymizationOptions): string {
  const merchants = new Map<string, string>();
  const falseValue = (description: string): string => {
    const key = description.trim().toUpperCase();
    if (!merchants.has(key)) merchants.set(key, `ESTABELECIMENTO ${pad(merchants.size + 1)}`);
    return merchants.get(key) as string;
  };

  // 1) merchants on the entry lines (before touching dates, so the pattern still matches)
  let output = text
    .split('\n')
    .map((line) => line.replace(LINE_DEFAULT, (_t, ind: string, date: string, esp: string, desc: string, value: string) => `${ind}${date}${esp}${falseValue(desc)}${value}`))
    .join('\n');

  // 2) names of people
  options.names.forEach((name, i) => {
    if (name.trim() === '') return;
    output = output.replace(new RegExp(`(?<![\\p{L}\\d])${escape(name.trim())}(?![\\p{L}\\d])`, 'giu'), `Pessoa ${i + 1}`);
  });

  // 3) documents and contacts (before the dates: the CNPJ has a slash)
  output = output.replace(CNPJ, '00.000.000/0000-00').replace(CPF, '000.000.000-00').replace(EMAIL, 'person@example.com').replace(Phone, '(00) 00000-0000');

  // 4) datas, todas pelo mesmo deslocamento
  output = output
    .replace(DATE_COMPLETE, (t, d: string, m: string, a: string) => {
      const n = shift(Number(a), Number(m), Number(d), options.offsetDays);
      return n === null ? t : `${pad(n.day)}/${pad(n.month)}/${n.year}`;
    })
    .replace(DATE_ISO, (t, a: string, m: string, d: string) => {
      const n = shift(Number(a), Number(m), Number(d), options.offsetDays);
      return n === null ? t : `${n.year}-${pad(n.month)}-${pad(n.day)}`;
    })
    .replace(DATE_SHORT, (t, d: string, m: string) => {
      const n = shift(options.referenceYear, Number(m), Number(d), options.offsetDays);
      return n === null ? t : `${pad(n.day)}/${pad(n.month)}`;
    });
  return output;
}

function main(argv: readonly string[]): number {
  const value = (name: string): string | undefined => argv[argv.indexOf(name) + 1];
  const [input, output] = [value('--input'), value('--output')];
  if (argv.includes('--help') || !input || !output) {
    process.stdout.write('Usage: pnpm anonymize --input <file.txt> --output <file.txt> [--names "Ana Silva,Ana"] [--days 37] [--year 2027]\n');
    return argv.includes('--help') ? 0 : 2;
  }
  const names = (value('--names') ?? '').split(',').map((n) => n.trim()).filter((n) => n !== '');
  writeFileSync(output, anonymize(readFileSync(input, 'utf8'), { names, offsetDays: Number(value('--days') ?? 37), referenceYear: Number(value('--year') ?? 2027) }));
  return 0;
}

if (process.argv[1]?.endsWith('anonymize.ts')) process.exitCode = main(process.argv.slice(2));
