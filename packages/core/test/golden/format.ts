import { z } from 'zod';
import { cents, referenceMonth, civilDate, ppm } from '../../src/types/brands';
import type { Snapshot } from '../../src/projection/snapshot';

/** Format of the golden files (synthetic ones in `synthetic/`, real ones in `real-goldens/`, outside git). */

const zCents = z.number().int().transform((n) => cents(n));
const zCivilDate = z.string().transform((s) => civilDate(s));
const zReferenceMonth = z.string().transform((s) => referenceMonth(s));
const zPpm = z.number().int().transform((n) => ppm(n));

const account = z.object({
  id: z.string(), name: z.string(),
  type: z.enum(['checking', 'savings', 'cash', 'reserve', 'investment']),
  inCash: z.boolean(), inPosition: z.boolean(),
}).strict();

const transaction = z.object({
  id: z.string(),
  type: z.enum(['expense', 'income', 'transfer', 'statement_payment', 'debt_payment', 'reversal']),
  amount: zCents, totalAmount: zCents, date: zCivilDate,
  accountId: z.string().nullable(), cardId: z.string().nullable(), destinationAccountId: z.string().nullable(),
  statementId: z.string().nullable(), debtId: z.string().nullable(), billId: z.string().nullable(),
  referenceMonth: zReferenceMonth.nullable(), incomeId: z.string().nullable(), receivableId: z.string().nullable(),
  reversedId: z.string().nullable(), nInstallments: z.number().int(), source: z.string(),
  externalId: z.string().nullable(), description: z.string(),
  category: z.string().nullable().default(null), counterpart: z.string().nullable().default(null),
}).strict();

export const snapshotSchema = z.object({
  accounts: z.array(account),
  reportedBalances: z.array(z.object({ accountId: z.string().nullable(), debtId: z.string().nullable(), date: zCivilDate, amount: zCents }).strict()),
  cards: z.array(z.object({ id: z.string(), name: z.string(), closingDay: z.number().int(), dueDay: z.number().int(), paymentAccountId: z.string(), archived: z.boolean().default(false) }).strict()),
  statements: z.array(z.object({
    id: z.string(), referenceMonth: zReferenceMonth, closesAt: zCivilDate, dueAt: zCivilDate, cardId: z.string(), reportedTotal: zCents.nullable(),
  }).strict()),
  transactions: z.array(transaction),
  installments: z.array(z.object({
    transactionId: z.string(), number: z.number().int(), total: z.number().int(), amount: zCents,
    statementId: z.string().nullable(), dueAt: zCivilDate.nullable(), referenceMonth: zReferenceMonth,
  }).strict()),
  bills: z.array(z.object({
    id: z.string(), description: z.string(), amount: zCents, recurrence: z.enum(['monthly', 'yearly', 'once']),
    dueDay: z.number().int(), dueMonth: z.number().int().nullable(), start: zCivilDate, end: zCivilDate.nullable(),
  }).strict()),
  incomes: z.array(z.object({
    id: z.string(), type: z.enum(['fixed', 'one_off', 'variable']), amount: zCents.nullable(), floor: zCents.nullable(),
    day: z.number().int().nullable(), referenceMonth: zReferenceMonth.nullable(), start: zCivilDate, end: zCivilDate.nullable(),
  }).strict()),
  receivables: z.array(z.object({ id: z.string(), transactionId: z.string(), amount: zCents.nullable(), combinedDate: zCivilDate.nullable(), paidOffAt: zCivilDate.nullable() }).strict()),
  debts: z.array(z.object({
    id: z.string(), description: z.string(), rate: zPpm.nullable(), plannedPayment: zCents.nullable(),
    dueDay: z.number().int().nullable(), priority: z.number().int(), paidOffAt: zCivilDate.nullable(),
  }).strict()),
}).strict();

const expectedStep = z.object({
  referenceMonth: z.string(),
  monthEndCash: z.number().int().optional(),
  monthEndPosition: z.number().int().optional(),
  inflows: z.number().int().optional(),
  bills: z.number().int().optional(),
  paidStatements: z.number().int().optional(),
  debtPayments: z.number().int().optional(),
  debtInterest: z.number().int().optional(),
  totalDailySpending: z.number().int().optional(),
  surplus: z.number().int().optional(),
  explanation: z.string().optional(),
}).strict();

export const goldenSchema = z.object({
  description: z.string(),
  today: zCivilDate,
  parameters: z.object({ dailySpending: zCents, surplusStrategy: z.enum(['avalanche', 'manual_order']) }).strict(),
  snapshot: snapshotSchema,
  expected: z.object({ exitMonth: z.string().nullable().optional(), steps: z.array(expectedStep) }).strict(),
}).strict();

export type Golden = z.output<typeof goldenSchema>;
export type ExpectedStep = z.infer<typeof expectedStep>;
export type SnapshotGolden = Snapshot;
