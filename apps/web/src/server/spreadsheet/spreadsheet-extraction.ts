import { failure, formatBrDate, fromEpochDays, ok, parseDateText, toEpochDays } from '@dape/core';
import type { CivilDate, Result } from '@dape/core';
import { parseDocumentInstallment } from '../ai/extraction/lines-for-proposals';
import type { ExtractedLine, Extraction } from '../ai/extraction/extraction-schema';
import { isXlsx, readXlsx } from './read-xlsx';
import { readCsv } from './read-csv';
import type { Rows } from './read-csv';

export const MAX_SPREADSHEET_LINES = 300;
export type SpreadsheetError = 'columns' | 'direction' | 'empty' | 'too_many' | 'unreadable';

interface Columns {
  date: number;
  description: number;
  /** One column with a sign, or one for each way. */
  amount: { signed: number } | { credit: number; debit: number };
  /** Says D or C, for banks that print the amount without a sign. */
  direction: number;
  installment: number;
}

const HEADER_SEARCH_ROWS = 40;
const DESCRIPTIONS = [/^descri/, /^titulo|^title/, /^estabelecimento/, /^historico/, /^lancamento/, /^(memo|detalhe)/];
const PAYMENT = /^(pag|pagamento|pgto|pagto)\b(?!\*)|^(credito por|inclusao de) pagamento\b/;
const GIVEN_BACK = /^(estorno|reembolso|devolucao|cancelamento)\b/;
const BALANCE = /^saldo\b/;
const TOTAL = /^(sub)?total( (a|da|das|de|desta|do|dos|geral)\b.*)?$/;
const STATEMENT_TOTAL = /^total( geral| da fatura| desta fatura)?$/;
const STATEMENT_PAID = /^(pag|pagamento|pgto|pagto)\b.*\b(fatura|cartao)\b/;
const INSTALLMENT_IN_DESCRIPTION = /parc(?:ela)?\.?\s*\d{1,3}\s*(?:\/|de)\s*\d{1,3}/i;
const PAID_STATEMENT_WARNING = 'Há pagamento de fatura nesta planilha. Se as compras desse cartão já estão no app, desmarque o pagamento para não contar duas vezes.';
/** Day zero of Excel's calendar. */
const EXCEL_EPOCH = toEpochDays('1899-12-30' as CivilDate);

const fold = (text: string): string => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
/** Also "S A L D O" as "saldo". */
const words = (text: string): string => fold(text).replace(/\b(\p{L}) (?=\p{L}\b)/gu, '$1');

/** On a card, "Tipo: crédito" is how it was paid, not which way the money went. */
function columnsOf(row: readonly string[], method: 'account' | 'card'): Columns | null {
  const names = row.map(fold);
  const find = (test: (name: string) => boolean): number => names.findIndex(test);
  const date = find((n) => /^(data|date|dt)(?![a-z])/.test(n));
  const description = DESCRIPTIONS.map((d) => names.findIndex((n, i) => i !== date && d.test(n))).find((i) => i >= 0) ?? -1;
  const isAmount = (n: string): boolean => /^(valor|amount|quantia)/.test(n) && !/us\$|usd|dolar/.test(n);
  const inReais = find((n) => isAmount(n) && n.includes('r$'));
  const signed = inReais >= 0 ? inReais : find(isAmount);
  const [credit, debit] = [find((n) => /^(credito|entrada)/.test(n)), find((n) => /^(debito|saida)/.test(n))];
  if (date < 0 || description < 0 || (signed < 0 && (credit < 0 || debit < 0))) return null;
  const ways = method === 'account' ? /^(d\/c|c\/d|dc|deb_cred|natureza|tipo|debito\/credito|credito\/debito)/ : /^(d\/c|c\/d|dc|deb_cred|natureza|debito\/credito|credito\/debito)/;
  return { date, description, direction: find((n) => ways.test(n)), amount: signed >= 0 ? { signed } : { credit, debit }, installment: find((n) => /^(parcela|tipo)/.test(n)) };
}

/** "D", "Débito" or the end of "18,50 D". */
function directionOf(text: string): 'debit' | 'credit' | null {
  if (/^(d|deb|debito|saida)$/.test(fold(text))) return 'debit';
  return /^(c|cred|credito|entrada)$/.test(fold(text)) ? 'credit' : null;
}

/** Text of a cell → signed cents. Only what has a single reading: "1,234" may be one real or a thousand. */
function centsOf(cell: string): number | null {
  const text = cell.replace(/r\$/i, '').replace(/\s/g, '').replace('−', '-').replace(/(\d)[dc]$/i, '$1');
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
  const compact = /^(20\d{2})(\d{2})(\d{2})$/.exec(text);
  if (compact) return dateOf(`${compact[1]}-${compact[2]}-${compact[3]}`);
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
  /** When the bank says it apart from the sign. */
  direction: 'debit' | 'credit' | null;
  raw: string;
}

function entryOf(row: readonly string[], c: Columns): Entry | null {
  const cell = (i: number): string => (row[i] ?? '').trim();
  const [date, description] = [dateOf(cell(c.date)), cell(c.description)];
  if (date === null || description === '') return null;
  const inColumn = cell(c.installment);
  const installment = parseDocumentInstallment(inColumn) !== null ? inColumn : INSTALLMENT_IN_DESCRIPTION.test(description) ? description : null;
  if ('signed' in c.amount) {
    const raw = cell(c.amount.signed);
    const direction = directionOf(cell(c.direction)) ?? directionOf(/\d\s*([a-z])$/i.exec(raw)?.[1] ?? '');
    return { date, description, installment, cents: centsOf(raw), direction, raw };
  }
  const [credit, debit] = [cell(c.amount.credit), cell(c.amount.debit)];
  const [came, went] = [credit === '' ? 0 : centsOf(credit), debit === '' ? 0 : centsOf(debit)];
  return { date, description, installment, cents: came === null || went === null ? null : Math.abs(came) - Math.abs(went), direction: null, raw: `${credit} ${debit}`.trim() };
}

function toLine(e: Entry, method: 'account' | 'card', purchaseSign: 1 | -1): ExtractedLine {
  const spent = e.direction !== null ? (e.direction === 'debit' ? 1 : -1) : e.cents === null ? 1 : e.cents * purchaseSign;
  const text = words(e.description);
  const kind = method === 'account' ? 'charge' : BALANCE.test(text) ? 'previous_balance' : spent >= 0 ? 'charge' : PAYMENT.test(text) ? 'payment' : 'refund';
  return {
    date_text: e.date, description: e.description, amount_text: e.cents === null ? e.raw : amountText(e.cents),
    direction: spent < 0 ? 'credit' : 'debit', kind, installment_text: e.installment, category: null,
  };
}

/** The total a card statement prints on a row of its own. */
function totalOf(row: readonly string[], c: Columns): string | null {
  const read = 'signed' in c.amount ? centsOf(row[c.amount.signed] ?? '') : null;
  return read === null || read === 0 ? null : amountText(read);
}

/** On a card, most banks write a purchase as positive and some as negative: what most lines are says which. */
function purchaseSignOn(entries: readonly Entry[]): 1 | -1 {
  const purchases = entries.filter((e) => e.cents !== null && e.direction === null && !PAYMENT.test(words(e.description)) && !GIVEN_BACK.test(words(e.description)));
  return purchases.filter((e) => (e.cents as number) < 0).length > purchases.length / 2 ? -1 : 1;
}

/**
 * Rows of a statement → the same `Extraction` the AI produces, but read only by code. The header is recognized by the
 * names of the columns. `method` decides what the sign means.
 */
export function extractionFromRows(rows: Rows, method: 'account' | 'card'): Result<Extraction, SpreadsheetError> {
  const header = rows.slice(0, HEADER_SEARCH_ROWS).findIndex((r) => columnsOf(r, method) !== null);
  const columns = columnsOf(rows[header] ?? [], method);
  if (columns === null) return failure('columns');
  const body = rows.slice(header + 1).filter((r) => r.some((cell) => cell.trim() !== ''));
  const label = (r: Rows[number]): string => words(r[columns.description] ?? '');
  const totals = body.filter((r) => TOTAL.test(label(r)));
  const read = body.filter((r) => !totals.includes(r)).map((r) => entryOf(r, columns));
  const isBalance = (e: Entry): boolean => BALANCE.test(words(e.description));
  const entries = read.filter((e): e is Entry => e !== null && e.cents !== 0 && e.raw !== '' && !(method === 'account' && isBalance(e)));
  if (entries.length === 0) return failure('empty');
  if (entries.length > MAX_SPREADSHEET_LINES) return failure('too_many');
  // Everything as income would be a guess: no sign, no column that says it.
  if (method === 'account' && 'signed' in columns.amount && entries.every((e) => e.direction === null && (e.cents ?? 1) > 0)) return failure('direction');

  const purchaseSign = method === 'card' ? purchaseSignOn(entries) : -1;
  const lost = read.filter((e) => e === null || (e.raw === '' && !isBalance(e))).length;
  const statementTotal = method === 'card' ? totals.filter((r) => STATEMENT_TOTAL.test(label(r))).map((r) => totalOf(r, columns)).find((t) => t !== null) : undefined;
  return ok({
    document_type: method === 'card' ? 'card_statement' : 'account_bank_statement',
    issuer_text: null, closing_text: null, due_date_text: null, total_text: statementTotal ?? null,
    lines: entries.map((e) => toLine(e, method, purchaseSign)),
    warnings: [
      ...(lost === 0 ? [] : [`${lost === 1 ? '1 linha da planilha ficou de fora: não tem' : `${lost} linhas da planilha ficaram de fora: não têm`} data, descrição ou valor que eu consiga ler.`]),
      ...(method === 'account' && entries.some((e) => STATEMENT_PAID.test(words(e.description))) ? [PAID_STATEMENT_WARNING] : []),
    ],
  });
}

export function readSpreadsheet(bytes: Uint8Array, method: 'account' | 'card'): Result<Extraction, SpreadsheetError> {
  try {
    return extractionFromRows(isXlsx(bytes) ? readXlsx(bytes) : readCsv(bytes), method);
  } catch {
    return failure('unreadable');
  }
}
