import { failure, formatBrDate, fromEpochDays, ok, parseDateText, toEpochDays } from '@dape/core';
import type { CivilDate, Result } from '@dape/core';
import { parseDocumentInstallment } from '../ai/extraction/lines-for-proposals';
import type { ExtractedLine, Extraction } from '../ai/extraction/extraction-schema';
import { isXlsx, readXlsx } from './read-xlsx';
import { readCsv } from './read-csv';
import type { Rows } from './read-csv';

export const MAX_SPREADSHEET_LINES = 300;
export type SpreadsheetError = 'columns' | 'empty' | 'too_many' | 'unreadable';

interface Columns {
  date: number;
  description: number;
  /** One column with a sign, or one for each way. */
  amount: { signed: number } | { credit: number; debit: number };
  installment: number;
}

const HEADER_SEARCH_ROWS = 40;
const DESCRIPTIONS = [/^descri/, /^titulo|^title/, /^estabelecimento/, /^historico/, /^lancamento/, /^(memo|detalhe)/];
const PAYMENT = /^(pagamento|pgto|pagto)\b/;
const BALANCE = /^saldo\b/;
const INSTALLMENT_IN_DESCRIPTION = /parc(?:ela)?\.?\s*\d{1,3}\s*(?:\/|de)\s*\d{1,3}/i;
/** Day zero of Excel's calendar. */
const EXCEL_EPOCH = toEpochDays('1899-12-30' as CivilDate);

const fold = (text: string): string => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

function columnsOf(row: readonly string[]): Columns | null {
  const names = row.map(fold);
  const find = (test: (name: string) => boolean): number => names.findIndex(test);
  const date = find((n) => /^(data|date|dt)\b/.test(n));
  const description = DESCRIPTIONS.map((d) => names.findIndex((n, i) => i !== date && d.test(n))).find((i) => i >= 0) ?? -1;
  const isAmount = (n: string): boolean => /^(valor|amount|quantia)/.test(n) && !/us\$|usd|dolar/.test(n);
  const inReais = find((n) => isAmount(n) && n.includes('r$'));
  const signed = inReais >= 0 ? inReais : find(isAmount);
  const [credit, debit] = [find((n) => /^(credito|entrada)/.test(n)), find((n) => /^(debito|saida)/.test(n))];
  if (date < 0 || description < 0 || (signed < 0 && (credit < 0 || debit < 0))) return null;
  return { date, description, amount: signed >= 0 ? { signed } : { credit, debit }, installment: find((n) => /^(parcela|tipo)/.test(n)) };
}

/** Text of a cell → signed cents. Only what has a single reading: "1,234" may be one real or a thousand. */
function centsOf(cell: string): number | null {
  const text = cell.replace(/r\$/i, '').replace(/\s/g, '').replace('−', '-');
  const negative = /^-|-$|^\(.*\)$/.test(text);
  const digits = text.replace(/^[-+(]|[-)]$/g, '');
  let decimal: string;
  if (/^\d{1,3}(\.\d{3})+$/.test(digits)) decimal = digits.replaceAll('.', '');
  else if (/^\d+(\.\d+)?(e[+-]?\d+)?$/i.test(digits)) decimal = digits;
  else if (/^(\d+|\d{1,3}(\.\d{3})+),\d{1,2}$/.test(digits)) decimal = digits.replaceAll('.', '').replace(',', '.');
  else if (/^\d{1,3}(,\d{3})+\.\d{1,2}$/.test(digits)) decimal = digits.replaceAll(',', '');
  else return null;
  // Excel stores 18,50 as 18.500000000000004: two places give back what was typed.
  const cents = Number(Number(decimal).toFixed(2).replace('.', ''));
  if (!Number.isSafeInteger(cents)) return null;
  return negative ? -cents : cents;
}

const amountText = (cents: number): string => {
  const digits = String(Math.abs(cents)).padStart(3, '0');
  return `${digits.slice(0, -2)},${digits.slice(-2)}`;
};

function dateOf(cell: string): string | null {
  const text = cell.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?!\d)/.exec(text);
  const brazilian = /^\d{1,2}\/\d{1,2}(\/\d{2,4})?(?=\s|$)/.exec(text)?.[0];
  if (iso || brazilian !== undefined) {
    const written = iso ? `${iso[3]}/${iso[2]}/${iso[1]}` : (brazilian as string);
    return parseDateText(written, '2000-01-01' as CivilDate, 'past').ok ? written : null;
  }
  const day = /^(\d{5})(\.\d+)?$/.exec(text)?.[1];
  return day === undefined ? null : formatBrDate(fromEpochDays(EXCEL_EPOCH + Number(day)));
}

interface Entry {
  date: string;
  description: string;
  installment: string | null;
  /** Signed as written; null when it cannot be read. */
  cents: number | null;
  raw: string;
}

function entryOf(row: readonly string[], c: Columns): Entry | null {
  const cell = (i: number): string => (row[i] ?? '').trim();
  const [date, description] = [dateOf(cell(c.date)), cell(c.description)];
  if (date === null || description === '') return null;
  const inColumn = cell(c.installment);
  const installment = parseDocumentInstallment(inColumn) !== null ? inColumn : INSTALLMENT_IN_DESCRIPTION.test(description) ? description : null;
  if ('signed' in c.amount) return { date, description, installment, cents: centsOf(cell(c.amount.signed)), raw: cell(c.amount.signed) };
  const [credit, debit] = [cell(c.amount.credit), cell(c.amount.debit)];
  const [came, went] = [credit === '' ? 0 : centsOf(credit), debit === '' ? 0 : centsOf(debit)];
  return { date, description, installment, cents: came === null || went === null ? null : Math.abs(came) - Math.abs(went), raw: `${credit} ${debit}`.trim() };
}

function toLine(e: Entry, method: 'account' | 'card', purchaseSign: 1 | -1): ExtractedLine {
  const spent = e.cents === null ? 1 : e.cents * purchaseSign;
  const text = fold(e.description);
  const kind = method === 'account' ? 'charge' : BALANCE.test(text) ? 'previous_balance' : spent >= 0 ? 'charge' : PAYMENT.test(text) ? 'payment' : 'refund';
  return {
    date_text: e.date, description: e.description, amount_text: e.cents === null ? e.raw : amountText(e.cents),
    direction: spent < 0 ? 'credit' : 'debit', kind, installment_text: e.installment,
  };
}

/** On a card, most banks write a purchase as positive and some as negative: what most lines are says which. */
function purchaseSignOn(entries: readonly Entry[]): 1 | -1 {
  const purchases = entries.filter((e) => e.cents !== null && !PAYMENT.test(fold(e.description)));
  return purchases.filter((e) => (e.cents as number) < 0).length > purchases.length / 2 ? -1 : 1;
}

/**
 * Rows of a statement → the same `Extraction` the AI produces, but read only by code. The header is recognized by the
 * names of the columns. `method` decides what the sign means.
 */
export function extractionFromRows(rows: Rows, method: 'account' | 'card'): Result<Extraction, SpreadsheetError> {
  const header = rows.slice(0, HEADER_SEARCH_ROWS).findIndex((r) => columnsOf(r) !== null);
  const columns = columnsOf(rows[header] ?? []);
  if (columns === null) return failure('columns');
  const body = rows.slice(header + 1).filter((r) => r.some((cell) => cell.trim() !== ''));
  const read = body.map((r) => entryOf(r, columns));
  const entries = read.filter((e): e is Entry => e !== null && e.cents !== 0 && e.raw !== '' && !(method === 'account' && BALANCE.test(fold(e.description))));
  if (entries.length === 0) return failure('empty');
  if (entries.length > MAX_SPREADSHEET_LINES) return failure('too_many');

  const purchaseSign = method === 'card' ? purchaseSignOn(entries) : -1;
  const lost = read.filter((e) => e === null || (e.raw === '' && !BALANCE.test(fold(e.description)))).length;
  return ok({
    document_type: method === 'card' ? 'card_statement' : 'account_bank_statement',
    issuer_text: null, closing_text: null, due_date_text: null, total_text: null,
    lines: entries.map((e) => toLine(e, method, purchaseSign)),
    warnings: lost === 0 ? [] : [`${lost === 1 ? '1 linha da planilha ficou de fora: não tem' : `${lost} linhas da planilha ficaram de fora: não têm`} data, descrição ou valor que eu consiga ler.`],
  });
}

export function readSpreadsheet(bytes: Uint8Array, method: 'account' | 'card'): Result<Extraction, SpreadsheetError> {
  try {
    return extractionFromRows(isXlsx(bytes) ? readXlsx(bytes) : readCsv(bytes), method);
  } catch {
    return failure('unreadable');
  }
}
