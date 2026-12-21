import { z } from 'zod';
import { cents, period, dateCivil, ppm } from '../../src/types/brands';
import type { Snapshot } from '../../src/projection/snapshot';

/** Format of the golden files (synthetic in `synthetic/`, real in `golden-real/`, outside git). */

const zCents = z.number().int().transform((n) => cents(n));
const zDate = z.string().transform((s) => dateCivil(s));
const zPeriod = z.string().transform((s) => period(s));
const zPpm = z.number().int().transform((n) => ppm(n));

const account = z.object({
  id: z.string(), name: z.string(),
  type: z.enum(['checking', 'savings', 'money', 'reserve', 'investment']),
  entersInCash: z.boolean(), entersInPosition: z.boolean(),
}).strict();

const entry = z.object({
  id: z.string(),
  type: z.enum(['expense', 'revenue', 'transfer', 'payment_invoice', 'payment_debt', 'reversal']),
  value: zCents, valueTotal: zCents, date: zDate,
  accountId: z.string().nullable(), cardId: z.string().nullable(), accountDestinationId: z.string().nullable(),
  invoiceId: z.string().nullable(), debtId: z.string().nullable(), commitmentId: z.string().nullable(),
  period: zPeriod.nullable(), incomeId: z.string().nullable(), receivableId: z.string().nullable(),
  reversesId: z.string().nullable(), nInstallments: z.number().int(), source: z.string(),
  idExternal: z.string().nullable(), description: z.string(),
}).strict();

export const schemaSnapshot = z.object({
  accounts: z.array(account),
  balancesProvided: z.array(z.object({ accountId: z.string().nullable(), debtId: z.string().nullable(), date: zDate, value: zCents }).strict()),
  cards: z.array(z.object({ id: z.string(), name: z.string(), dayClosing: z.number().int(), dayDueDate: z.number().int(), accountPaymentId: z.string() }).strict()),
  invoices: z.array(z.object({
    id: z.string(), period: zPeriod, closesAt: zDate, dueAt: zDate, cardId: z.string(), totalProvided: zCents.nullable(),
  }).strict()),
  entries: z.array(entry),
  installments: z.array(z.object({
    entryId: z.string(), number: z.number().int(), total: z.number().int(), value: zCents,
    invoiceId: z.string().nullable(), dueAt: zDate.nullable(), period: zPeriod,
  }).strict()),
  commitments: z.array(z.object({
    id: z.string(), description: z.string(), value: zCents, recurrence: z.enum(['monthly', 'yearly', 'unique']),
    dayDueDate: z.number().int(), monthDueDate: z.number().int().nullable(), start: zDate, end: zDate.nullable(),
  }).strict()),
  incomes: z.array(z.object({
    id: z.string(), type: z.enum(['fixed', 'oneOff', 'variable']), value: zCents.nullable(), floor: zCents.nullable(),
    day: z.number().int().nullable(), period: zPeriod.nullable(), start: zDate, end: zDate.nullable(),
  }).strict()),
  receivable: z.array(z.object({ id: z.string(), value: zCents.nullable(), dateCombined: zDate.nullable(), settledAt: zDate.nullable() }).strict()),
  debts: z.array(z.object({
    id: z.string(), description: z.string(), rate: zPpm.nullable(), paymentPlanned: zCents.nullable(),
    dayDueDate: z.number().int().nullable(), priority: z.number().int(), settledAt: zDate.nullable(),
  }).strict()),
}).strict();

const stepExpected = z.object({
  period: z.string(),
  cashEndMonth: z.number().int().optional(),
  positionEndMonth: z.number().int().optional(),
  inputs: z.number().int().optional(),
  commitments: z.number().int().optional(),
  invoicesPaid: z.number().int().optional(),
  paymentsDebt: z.number().int().optional(),
  interestDebt: z.number().int().optional(),
  spendingDailyTotal: z.number().int().optional(),
  surplus: z.number().int().optional(),
  explanation: z.string().optional(),
}).strict();

export const schemaGolden = z.object({
  description: z.string(),
  today: zDate,
  parameters: z.object({ spendingDaily: zCents, strategySurplus: z.enum(['avalanche', 'manual_order']) }).strict(),
  snapshot: schemaSnapshot,
  expected: z.object({ exitMonth: z.string().nullable().optional(), steps: z.array(stepExpected) }).strict(),
}).strict();

export type Golden = z.output<typeof schemaGolden>;
export type StepExpected = z.infer<typeof stepExpected>;
export type GoldenSnapshot = Snapshot;
