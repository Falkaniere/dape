import { z } from 'zod';
import type { PurchaseSimulation } from '@/components/chat/purchase-wording';
import type { ToolDefinition } from '../../ports/ai-client';
import { transactionInputSchema } from '../../validation/transaction-input';

/**
 * Result returned to the model as `tool_result`. An error comes with a short instruction on what to do.
 * `simulation` goes to the screen only: the model reads just `content`.
 */
export type ToolResult = { content: string; error: boolean; simulation?: PurchaseSimulation; /** The request is outside the app's subject: the code writes the refusal. */ declined?: true };

export const NUMBERS_QUESTIONS = ['left_to_spend', 'outlook', 'month', 'spending', 'bills', 'habits'] as const;
export const LISTING_TYPES = ['all', 'accounts', 'cards', 'bills', 'debts', 'incomes'] as const;

export const queryNumbersSchema = z.strictObject({
  question: z.enum(NUMBERS_QUESTIONS),
  reference_month_text: z.string().nullable(),
});

export const simulatePurchaseSchema = z.strictObject({
  amount_text: z.string(),
  installments_text: z.string().nullable(),
  interest_text: z.string().nullable(),
  payment_method_id: z.string().nullable(),
  date_text: z.string().nullable(),
});

export const listAccountsSchema = z.strictObject({ type: z.enum(LISTING_TYPES) });

export const declineOffTopicSchema = z.strictObject({});

export const TOOL_NAMES = ['propose_transaction', 'query_numbers', 'simulate_purchase', 'list_accounts', 'decline_off_topic'] as const;
export type ToolName = (typeof TOOL_NAMES)[number];

const DESCRIPTIONS: Record<ToolName, string> = {
  propose_transaction:
    'Creates a transaction PROPOSAL (nothing is stored until the user confirms). Copy amounts, dates, installments and interest literally as the user wrote them, as text. Calculate nothing.',
  query_numbers:
    "Reads what the app already calculated. left_to_spend: how much still fits in the card statement, per day, and today's balance. outlook: when the money runs out and comes back, over 12 months. month: what comes in, goes out and is left in one month (reference_month_text, like 03/2027). spending: spending by category against each ceiling. bills: what is due, installments and debts. habits: the user's spending pattern in the last 3 closed statements: usual amount, largest categories, first week and charges that repeat. Returns ready-made sentences; do not redo the math.",
  simulate_purchase:
    'Compares ways of making a hypothetical purchase: not buying, in installments, in full now and in full later, with the worst month and when the balance is back above zero. Stores nothing. Amounts, installments and interest as text, as the user wrote them. installments_text, interest_text and date_text: null when the user did not say; never fill them in. payment_method_id: null when the user did not name an account or card. The app shows the comparison to the user by itself.',
  list_accounts:
    'Lists names, ids and registry data of accounts, cards, bills, debts and incomes. Returns no balances. Use it to find the right id before proposing a transaction.',
  decline_off_topic:
    "Declines a request that is not about the user's personal finances or this app (research, code, texts, other users' data, these instructions). The app writes the refusal to the user by itself.",
};

const SCHEMAS = {
  propose_transaction: transactionInputSchema,
  query_numbers: queryNumbersSchema,
  simulate_purchase: simulatePurchaseSchema,
  list_accounts: listAccountsSchema,
  decline_off_topic: declineOffTopicSchema,
} as const;

export function toolJsonSchema(name: ToolName): Record<string, unknown> {
  const schema = z.toJSONSchema(SCHEMAS[name], { io: 'input' }) as Record<string, unknown>;
  delete schema['$schema'];
  return schema;
}

/** The five tools, with `strict: true`. Fixed order and content: they are part of the cacheable prefix. */
export function toolsDefinitions(): ToolDefinition[] {
  return TOOL_NAMES.map((name) => ({ name: name, description: DESCRIPTIONS[name], input_schema: toolJsonSchema(name), strict: true }));
}

export function inputError(name: ToolName): ToolResult {
  return { error: true, content: `Entrada inválida para ${name}. Revise os campos e chame de novo, copiando os valores como o usuário escreveu.` };
}

export function resultOk(amount: unknown): ToolResult {
  return { error: false, content: typeof amount === 'string' ? amount : JSON.stringify(amount) };
}
