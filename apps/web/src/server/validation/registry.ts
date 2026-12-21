import { z } from 'zod';
import { cents, referenceMonth, parseDateText, parseInterestText, parseBrlAmount } from '@dape/core';
import type { Cents, ReferenceMonth, CivilDate, Ppm } from '@dape/core';

/**
 * Registry validation: `strict` Zod (any unknown field, such as the record owner, is rejected) and reading
 * of the texts by the core. The record owner never exists here: it comes from the verified session.
 */

export interface ValidationError {
  field: string;
  message: string;
}
export type ValidationResult<T> = { ok: true; value: T } | { ok: false; error: ValidationError };

export type AccountType = 'checking' | 'savings' | 'cash' | 'reserve' | 'investment';

interface Base {
  idempotencyKey: string;
}
export type RegistryInput = Base &
  (
    | { type: 'accounts'; name: string; account: AccountType; inCash: boolean; inPosition: boolean }
    | { type: 'cards'; name: string; closingDay: number; dueDay: number; paymentAccountId: string }
    | {
        type: 'bills'; description: string; amount: Cents; recurrence: 'monthly' | 'yearly' | 'once';
        dueDay: number; dueMonth: number | null; start: CivilDate; end: CivilDate | null;
      }
    | {
        type: 'debts'; debt: 'revolving' | 'overdraft' | 'loan' | 'financing' | 'other'; creditor: string;
        rate: Ppm | null; plannedPayment: Cents | null; dueDay: number | null; priority: number; balance: Cents | null;
      }
    | {
        type: 'incomes'; income: 'fixed' | 'one_off' | 'variable'; description: string; amount: Cents | null; floor: Cents | null;
        day: number | null; referenceMonth: ReferenceMonth | null; start: CivilDate; end: CivilDate | null; accountId: string;
      }
    | { type: 'balances'; accountId: string | null; debtId: string | null; amount: Cents }
    | { type: 'archive'; target: 'account' | 'card' | 'bill' | 'income' | 'debt'; id: string }
  );

const uuid = z.uuid();
const day = z.number().int().min(1).max(31);
const name = z.string().trim().min(1).max(80);
const key = z.uuid();

const schemas = {
  accounts: z.strictObject({
    idempotency_key: key, name, type: z.enum(['checking', 'savings', 'cash', 'reserve', 'investment']),
    in_cash: z.boolean().optional(), in_position: z.boolean().optional(),
  }),
  cards: z.strictObject({ idempotency_key: key, name, closing_day: day, due_day: day, payment_account_id: uuid }),
  bills: z.strictObject({
    idempotency_key: key, description: z.string().trim().min(1).max(120), amount_text: z.string(),
    recurrence: z.enum(['monthly', 'yearly', 'once']), due_day: day, due_month: z.number().int().min(1).max(12).optional(),
    start_text: z.string().optional(), end_text: z.string().optional(),
  }),
  debts: z.strictObject({
    idempotency_key: key, type: z.enum(['revolving', 'overdraft', 'loan', 'financing', 'other']), creditor: name,
    rate_text: z.string().optional(), planned_payment_text: z.string().optional(), due_day: day.optional(),
    priority: z.number().int().min(0).max(1000).optional(), balance_text: z.string().optional(),
  }),
  incomes: z.strictObject({
    idempotency_key: key, type: z.enum(['fixed', 'one_off', 'variable']), description: z.string().trim().max(120).optional(),
    amount_text: z.string().optional(), floor_text: z.string().optional(), day: day.optional(), reference_month_text: z.string().optional(),
    account_id: uuid, start_text: z.string().optional(), end_text: z.string().optional(),
  }),
  balances: z.strictObject({
    idempotency_key: key, account_id: uuid.optional(), debt_id: uuid.optional(), amount_text: z.string(), negative: z.boolean().optional(),
  }),
  archive: z.strictObject({ idempotency_key: key, type: z.enum(['account', 'card', 'bill', 'income', 'debt']), id: uuid }),
} as const;

const FIELD_MESSAGES: Readonly<Record<string, string>> = {
  closing_day: 'O dia de fechamento precisa estar entre 1 e 31.',
  due_day: 'O dia de vencimento precisa estar entre 1 e 31.',
  day: 'O dia precisa estar entre 1 e 31.',
  idempotency_key: 'Falta a chave de idempotência (um UUID).',
  name: 'Dê um nome de 1 a 80 caracteres.',
};

function failure(field: string, message: string): { ok: false; error: ValidationError } {
  return { ok: false, error: { field, message } };
}

function zodMessage(issue: z.core.$ZodIssue): ValidationError {
  if (issue.code === 'unrecognized_keys') {
    const field = issue.keys[0] ?? 'body';
    return { field, message: `O campo "${field}" não é aceito.` };
  }
  const field = String(issue.path[0] ?? 'body');
  return { field, message: FIELD_MESSAGES[field] ?? `Confira o campo "${field}".` };
}

function parseMoney(field: string, text: string | undefined, required: boolean, question?: string): ValidationResult<Cents | null> {
  if (text === undefined || text.trim() === '') {
    return required ? failure(field, question ?? 'Qual é o valor?') : { ok: true, value: null };
  }
  const r = parseBrlAmount(text);
  if (r.ok) return { ok: true, value: r.value };
  const messages = {
    imprecise: 'Preciso do valor exato. Qual é, certinho?',
    ambiguous: 'Não deu para ter certeza do valor. Escreva com vírgula, como 84,90.',
    invalid: 'Não entendi esse valor. Use algo como 84,90 ou 1.800.',
  } as const;
  return failure(field, messages[r.error]);
}

function parseDate(field: string, text: string | undefined, today: CivilDate, defaultValue: CivilDate | null): ValidationResult<CivilDate | null> {
  if (text === undefined || text.trim() === '') return { ok: true, value: defaultValue };
  const r = parseDateText(text, today, 'future');
  return r.ok ? { ok: true, value: r.value } : failure(field, 'Não entendi essa data. Use dd/mm/aaaa.');
}

function parseMoneyOrZero(field: string, text: string, negative: boolean): ValidationResult<Cents> {
  if (/^\s*(r\$\s*)?0+([.,]0+)?\s*$/i.test(text)) return { ok: true, value: cents(0) };
  const r = parseMoney(field, text, true);
  if (!r.ok) return r;
  return { ok: true, value: cents(negative ? -(r.value as number) : (r.value as number)) };
}

export function validateRegistry(type: string, body: unknown, today: CivilDate): ValidationResult<RegistryInput> {
  if (!(type in schemas)) return failure('type', 'Tipo de cadastro desconhecido.');
  const schema = schemas[type as keyof typeof schemas];
  const parsed = schema.safeParse(body);
  if (!parsed.success) return { ok: false, error: zodMessage(parsed.error.issues[0] as z.core.$ZodIssue) };
  const e = parsed.data as unknown as { idempotency_key: string };
  const idempotencyKey = e.idempotency_key;

  switch (type as keyof typeof schemas) {
    case 'accounts': {
      const d = e as unknown as z.infer<typeof schemas.accounts>;
      const positionOnly = d.type === 'reserve' || d.type === 'investment';
      return {
        ok: true,
        value: {
          idempotencyKey, type: 'accounts', name: d.name, account: d.type,
          inCash: d.in_cash ?? !positionOnly, inPosition: d.in_position ?? true,
        },
      };
    }
    case 'cards': {
      const d = e as unknown as z.infer<typeof schemas.cards>;
      return {
        ok: true,
        value: { idempotencyKey, type: 'cards', name: d.name, closingDay: d.closing_day, dueDay: d.due_day, paymentAccountId: d.payment_account_id },
      };
    }
    case 'bills': {
      const d = e as unknown as z.infer<typeof schemas.bills>;
      const amount = parseMoney('amount_text', d.amount_text, true);
      if (!amount.ok) return amount;
      if (d.recurrence === 'yearly' && d.due_month === undefined) return failure('due_month', 'Em que mês vence todo ano?');
      const start = parseDate('start_text', d.start_text, today, today);
      if (!start.ok) return start;
      const end = parseDate('end_text', d.end_text, today, null);
      if (!end.ok) return end;
      return {
        ok: true,
        value: {
          idempotencyKey, type: 'bills', description: d.description, amount: amount.value as Cents, recurrence: d.recurrence,
          dueDay: d.due_day, dueMonth: d.recurrence === 'yearly' ? (d.due_month ?? null) : null,
          start: start.value as CivilDate, end: end.value,
        },
      };
    }
    case 'debts': {
      const d = e as unknown as z.infer<typeof schemas.debts>;
      let rate: Ppm | null = null;
      if (d.rate_text !== undefined && d.rate_text.trim() !== '') {
        const t = parseInterestText(d.rate_text);
        if (!t.ok) return failure('rate_text', t.error === 'period_not_supported' ? 'Por enquanto só entendo juros ao mês. Qual é a taxa mensal?' : 'Não entendi a taxa. Use algo como 14,5% ao mês.');
        rate = t.value;
      }
      const payment = parseMoney('planned_payment_text', d.planned_payment_text, false);
      if (!payment.ok) return payment;
      const balance = parseMoney('balance_text', d.balance_text, false);
      if (!balance.ok) return balance;
      return {
        ok: true,
        value: {
          idempotencyKey, type: 'debts', debt: d.type, creditor: d.creditor, rate, plannedPayment: payment.value,
          dueDay: d.due_day ?? null, priority: d.priority ?? 0, balance: balance.value,
        },
      };
    }
    case 'incomes': {
      const d = e as unknown as z.infer<typeof schemas.incomes>;
      const start = parseDate('start_text', d.start_text, today, today);
      if (!start.ok) return start;
      const end = parseDate('end_text', d.end_text, today, null);
      if (!end.ok) return end;
      const common = { idempotencyKey, type: 'incomes' as const, income: d.type, description: d.description ?? '', start: start.value as CivilDate, end: end.value, accountId: d.account_id };
      if (d.type === 'variable') {
        const floor = parseMoneyOrZero('floor_text', d.floor_text ?? '', false);
        if (d.floor_text === undefined || d.floor_text.trim() === '') return failure('floor_text', 'Qual o mínimo que você costuma receber?');
        if (!floor.ok) return floor;
        return { ok: true, value: { ...common, amount: null, floor: floor.value, day: null, referenceMonth: null } };
      }
      const amount = parseMoney('amount_text', d.amount_text, true);
      if (!amount.ok) return amount;
      if (d.type === 'fixed') {
        if (d.day === undefined) return failure('day', 'Em que dia do mês você recebe?');
        return { ok: true, value: { ...common, amount: amount.value, floor: null, day: d.day, referenceMonth: null } };
      }
      const comp = /^\d{4}-\d{2}$/.test(d.reference_month_text ?? '') ? referenceMonth(d.reference_month_text as string) : null;
      if (comp === null) return failure('reference_month_text', 'Em que mês você vai receber? (aaaa-mm)');
      return { ok: true, value: { ...common, amount: amount.value, floor: null, day: d.day ?? null, referenceMonth: comp } };
    }
    case 'balances': {
      const d = e as unknown as z.infer<typeof schemas.balances>;
      if ((d.account_id === undefined) === (d.debt_id === undefined)) return failure('account_id', 'Informe a conta OU a dívida, não os dois.');
      const amount = parseMoneyOrZero('amount_text', d.amount_text, d.negative ?? false);
      if (!amount.ok) return amount;
      return { ok: true, value: { idempotencyKey, type: 'balances', accountId: d.account_id ?? null, debtId: d.debt_id ?? null, amount: amount.value } };
    }
    case 'archive': {
      const d = e as unknown as z.infer<typeof schemas.archive>;
      return { ok: true, value: { idempotencyKey, type: 'archive', target: d.type, id: d.id } };
    }
  }
}
