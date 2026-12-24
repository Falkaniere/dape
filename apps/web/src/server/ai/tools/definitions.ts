import { z } from 'zod';
import type { Cents, ReferenceMonth } from '@dape/core';
import type { ToolDefinition } from '../../ports/ai-client';
import { transactionInputSchema } from '../../validation/transaction-input';

/** Exit month without and with a simulated purchase, computed by the core. */
export interface SimulationComparison {
  exitBefore: ReferenceMonth | null;
  exitAfter: ReferenceMonth | null;
  /** First month in the red with the purchase. */
  shortfall: { referenceMonth: ReferenceMonth; amount: Cents } | null;
}

/**
 * Result returned to the model as `tool_result`. An error comes with a short instruction on what to do.
 * `simulation` goes to the screen only: the model reads just `content`.
 */
export type ToolResult = { content: string; error: boolean; simulation?: SimulationComparison };

export const MAP_QUESTIONS = ['summary', 'output_month', 'daily_spending', 'month_cash', 'debts', 'spending_for_date'] as const;
export const LISTING_TYPES = ['all', 'accounts', 'cards', 'bills', 'debts', 'incomes'] as const;

export const queryMapSchema = z.strictObject({
  question: z.enum(MAP_QUESTIONS),
  reference_month_text: z.string().nullable(),
  target_date_text: z.string().nullable(),
});

export const simulatePurchaseSchema = z.strictObject({
  amount_text: z.string(),
  installments_text: z.string().nullable(),
  interest_text: z.string().nullable(),
  payment_method_id: z.string().nullable(),
  date_text: z.string().nullable(),
});

export const listAccountsSchema = z.strictObject({ type: z.enum(LISTING_TYPES) });

export const TOOL_NAMES = ['propose_transaction', 'query_map', 'simulate_purchase', 'list_accounts'] as const;
export type ToolName = (typeof TOOL_NAMES)[number];

const DESCRIPTIONS: Record<ToolName, string> = {
  propose_transaction:
    'Creates a transaction PROPOSAL (nothing is stored until the user confirms). Copy amounts, dates, installments and interest literally as the user wrote them, as text. Calculate nothing.',
  query_map:
    "Reads the user's map already computed by the app: summary, exit month, daily spending, a month's cash, debts or the daily spending needed to exit by a date. Returns ready-made sentences; do not redo the math.",
  simulate_purchase:
    'Simulates a hypothetical purchase and compares before and after (exit month, daily spending, months with negative cash). Stores nothing. Amounts and installments as text, as the user wrote them.',
  list_accounts:
    'Lists names, ids and registry data of accounts, cards, bills, debts and incomes. Returns no balances. Use it to find the right id before proposing a transaction.',
};

const SCHEMAS = {
  propose_transaction: transactionInputSchema,
  query_map: queryMapSchema,
  simulate_purchase: simulatePurchaseSchema,
  list_accounts: listAccountsSchema,
} as const;

export function toolJsonSchema(name: ToolName): Record<string, unknown> {
  const schema = z.toJSONSchema(SCHEMAS[name], { io: 'input' }) as Record<string, unknown>;
  delete schema['$schema'];
  return schema;
}

/** The four tools, with `strict: true`. Fixed order and content: they are part of the cacheable prefix. */
export function toolsDefinitions(): ToolDefinition[] {
  return TOOL_NAMES.map((name) => ({ name: name, description: DESCRIPTIONS[name], input_schema: toolJsonSchema(name), strict: true }));
}

export function inputError(name: ToolName): ToolResult {
  return { error: true, content: `Entrada inválida para ${name}. Revise os campos e chame de novo, copiando os valores como o usuário escreveu.` };
}

export function resultOk(amount: unknown): ToolResult {
  return { error: false, content: typeof amount === 'string' ? amount : JSON.stringify(amount) };
}
