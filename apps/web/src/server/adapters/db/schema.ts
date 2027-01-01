import { bigint, boolean, date, integer, jsonb, pgSchema, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/**
 * Mirror of the migrations (supabase/migrations). The source of truth for RLS, grants, checks and triggers is the SQL:
 * there is no `pgPolicy` here. Money in `bigint` (bigint mode) and civil dates as 'YYYY-MM-DD' strings.
 */
export const app = pgSchema('app');

const money = (name: string) => bigint(name, { mode: 'bigint' });
const civilDate = (name: string) => date(name, { mode: 'string' });
const instant = (name: string) => timestamp(name, { withTimezone: true, mode: 'string' });

export const accountType = app.enum('account_type', ['checking', 'savings', 'cash', 'reserve', 'investment']);
export const surplusStrategy = app.enum('surplus_strategy', ['avalanche', 'manual_order']);
export const transactionType = app.enum('transaction_type', [
  'expense', 'income', 'transfer', 'statement_payment', 'debt_payment', 'reversal',
]);
export const transactionSource = app.enum('transaction_source', ['manual', 'chat', 'photo', 'pdf', 'ofx', 'csv', 'open_finance', 'spreadsheet']);
export const recurrence = app.enum('recurrence', ['monthly', 'yearly', 'once']);
export const incomeType = app.enum('income_type', ['fixed', 'one_off', 'variable']);
export const messageRole = app.enum('message_role', ['user', 'assistant', 'system']);
export const proposalStatus = app.enum('proposal_status', ['pending', 'confirmed', 'discarded', 'expired']);

export const profiles = app.table('profiles', {
  userId: uuid('user_id').primaryKey(),
  displayName: text('display_name'),
  dataVersion: bigint('data_version', { mode: 'number' }).notNull(),
  createdAt: instant('created_at').notNull(),
});

export const preferences = app.table('preferences', {
  userId: uuid('user_id').primaryKey(),
  surplusStrategy: surplusStrategy('surplus_strategy').notNull(),
  dailySpendingCents: money('daily_spending_cents').notNull(),
  targetDate: civilDate('target_date'),
  monthlyAiLimitMicrousd: money('monthly_ai_limit_microusd').notNull(),
});

export const categoryCeilings = app.table('category_ceilings', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  category: text('category').notNull(),
  amountCents: money('amount_cents'),
  createdAt: instant('created_at').notNull(),
});

export const consents = app.table('consents', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  termsVersion: text('terms_version').notNull(),
  acceptedAt: instant('accepted_at').notNull(),
  revokedAt: instant('revoked_at'),
});

export const accounts = app.table('accounts', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  name: text('name').notNull(),
  type: accountType('type').notNull(),
  inCash: boolean('enters_cash').notNull(),
  inPosition: boolean('enters_position').notNull(),
  archivedAt: instant('archived_at'),
  createdAt: instant('created_at').notNull(),
});

export const reportedBalances = app.table('reported_balances', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  accountId: uuid('account_id'),
  debtId: uuid('debt_id'),
  date: civilDate('date').notNull(),
  amountCents: money('amount_cents').notNull(),
  source: text('source').notNull(),
  createdAt: instant('created_at').notNull(),
});

export const cards = app.table('cards', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  name: text('name').notNull(),
  closingDay: integer('closing_day').notNull(),
  dueDay: integer('due_day').notNull(),
  paymentAccountId: uuid('payment_account_id').notNull(),
  archivedAt: instant('archived_at'),
  createdAt: instant('created_at').notNull(),
});

export const statements = app.table('statements', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  cardId: uuid('card_id').notNull(),
  referenceMonth: civilDate('reference_month').notNull(),
  closesAt: civilDate('closes_at').notNull(),
  dueAt: civilDate('due_at').notNull(),
  reportedTotalCents: money('reported_total_cents'),
  createdAt: instant('created_at').notNull(),
});

export const debts = app.table('debts', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  type: text('type').notNull(),
  creditor: text('creditor').notNull(),
  monthlyRatePpm: integer('monthly_rate_ppm'),
  plannedPaymentCents: money('planned_payment_cents'),
  dueDay: integer('due_day'),
  priority: integer('priority').notNull(),
  paidOffAt: civilDate('paid_off_at'),
  createdAt: instant('created_at').notNull(),
});

export const bills = app.table('bills', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  description: text('description').notNull(),
  amountCents: money('amount_cents').notNull(),
  recurrence: recurrence('recurrence').notNull(),
  dueDay: integer('due_day').notNull(),
  dueMonth: integer('due_month'),
  start: civilDate('start_date').notNull(),
  end: civilDate('end_date'),
  accountId: uuid('account_id'),
  cardId: uuid('card_id'),
  archivedAt: instant('archived_at'),
  createdAt: instant('created_at').notNull(),
});

export const billChanges = app.table('bill_changes', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  billId: uuid('bill_id').notNull(),
  fromMonth: civilDate('from_month').notNull(),
  amountCents: money('amount_cents').notNull(),
  dueDay: integer('due_day').notNull(),
  createdAt: instant('created_at').notNull(),
});

export const incomes = app.table('incomes', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  type: incomeType('type').notNull(),
  description: text('description').notNull(),
  amountCents: money('amount_cents'),
  floorCents: money('floor_cents'),
  day: integer('day'),
  referenceMonth: civilDate('reference_month'),
  start: civilDate('start_date').notNull(),
  end: civilDate('end_date'),
  accountId: uuid('account_id').notNull(),
  archivedAt: instant('archived_at'),
  createdAt: instant('created_at').notNull(),
});

export const counterparts = app.table('counterparts', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  nickname: text('nickname').notNull(),
  createdAt: instant('created_at').notNull(),
});

export const transactions = app.table('transactions', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  type: transactionType('type').notNull(),
  amountCents: money('amount_cents').notNull(),
  totalAmountCents: money('total_amount_cents').notNull(),
  date: civilDate('date').notNull(),
  description: text('description').notNull(),
  category: text('category'),
  accountId: uuid('account_id'),
  cardId: uuid('card_id'),
  destinationAccountId: uuid('destination_account_id'),
  statementId: uuid('statement_id'),
  debtId: uuid('debt_id'),
  billId: uuid('bill_id'),
  referenceMonth: civilDate('reference_month'),
  incomeId: uuid('income_id'),
  receivableId: uuid('receivable_id'),
  reversedId: uuid('reversed_id'),
  duplicateOfId: uuid('duplicate_id'),
  installments: integer('installments').notNull(),
  interestPpm: integer('interest_ppm'),
  source: transactionSource('source').notNull(),
  externalId: text('external_id'),
  documentId: uuid('document_id'),
  proposalId: uuid('proposal_id'),
  createdAt: instant('created_at').notNull(),
  undoneAt: instant('undone_at'),
});

export const receivables = app.table('receivables', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  counterpartId: uuid('counterpart_id').notNull(),
  transactionId: uuid('transaction_id').notNull(),
  amountCents: money('amount_cents'),
  combinedDate: civilDate('combined_date'),
  paidOffAt: civilDate('paid_off_at'),
  createdAt: instant('created_at').notNull(),
});

export const installments = app.table('installments', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  transactionId: uuid('transaction_id').notNull(),
  number: integer('number').notNull(),
  total: integer('total').notNull(),
  amountCents: money('amount_cents').notNull(),
  statementId: uuid('statement_id'),
  dueAt: civilDate('due_at'),
  referenceMonth: civilDate('reference_month').notNull(),
  createdAt: instant('created_at').notNull(),
});

export const conversations = app.table('conversations', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  createdAt: instant('created_at').notNull(),
});

export const messages = app.table('messages', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  conversationId: uuid('conversation_id').notNull(),
  role: messageRole('role').notNull(),
  text: text('text').notNull(),
  createdAt: instant('created_at').notNull(),
});

export const documents = app.table('documents', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  path: text('path').notNull(),
  mime: text('mime').notNull(),
  bytes: money('bytes').notNull(),
  sha256: text('sha256').notNull(),
  status: text('status').notNull(),
  deleteAt: instant('delete_at'),
  deletedAt: instant('deleted_at'),
  createdAt: instant('created_at').notNull(),
});

export const batches = app.table('batches', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  documentId: uuid('document_id').notNull(),
  source: text('source').notNull(),
  createdAt: instant('created_at').notNull(),
  decidedAt: instant('decided_at'),
  documentTotalCents: money('document_total_cents'),
  carriedCents: money('carried_cents').notNull(),
  warnings: text('warnings').array().notNull(),
});

export const discrepancies = app.table('discrepancies', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  batchId: uuid('batch_id').notNull(),
  cardId: uuid('card_id'),
  referenceMonth: civilDate('reference_month'),
  amountCents: money('amount_cents').notNull(),
  status: text('status').notNull(),
  createdAt: instant('created_at').notNull(),
});

export const proposals = app.table('proposals', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  batchId: uuid('batch_id'),
  messageId: uuid('message_id'),
  status: proposalStatus('status').notNull(),
  data: jsonb('data').notNull(),
  missingFields: text('missing_fields').array().notNull(),
  suspectedDuplicateOf: uuid('suspected_duplicate_of'),
  transactionId: uuid('transaction_id'),
  expiresAt: instant('expires_at').notNull(),
  createdAt: instant('created_at').notNull(),
});

export const aiUsage = app.table('ai_usage', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  route: text('route').notNull(),
  model: text('model').notNull(),
  tokensInput: integer('tokens_input').notNull(),
  tokensOutput: integer('tokens_output').notNull(),
  tokensCacheWrite: integer('tokens_cache_write').notNull(),
  tokensCacheRead: integer('tokens_cache_read').notNull(),
  costMicrousd: money('cost_microusd').notNull(),
  createdAt: instant('created_at').notNull(),
});

export const monthlyAiUsage = app.table('ai_usage_monthly', {
  userId: uuid('user_id').notNull(),
  month: civilDate('month').notNull(),
  reservedMicrousd: money('reserved_microusd').notNull(),
  spendingMicrousd: money('spending_microusd').notNull(),
});

export const idempotencyKeys = app.table('idempotency_keys', {
  userId: uuid('user_id').notNull(),
  key: uuid('key').notNull(),
  route: text('route').notNull(),
  statusHttp: integer('status_http').notNull(),
  resourceId: uuid('resource_id'),
  createdAt: instant('created_at').notNull(),
});

export const events = app.table('events', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  action: text('action').notNull(),
  entity: text('entity').notNull(),
  entityId: uuid('entity_id'),
  createdAt: instant('created_at').notNull(),
});

/** Sign-up by invitation (0010). Read and written only through the database's functions. */
export const signupSettings = app.table('signup_settings', {
  single: boolean('single').primaryKey(),
  inviteOnly: boolean('invite_only').notNull(),
});

export const waitlist = app.table('waitlist', {
  email: text('email').primaryKey(),
  createdAt: instant('created_at').notNull(),
  invitedAt: instant('invited_at'),
});

export const admins = app.table('admins', { userId: uuid('user_id').primaryKey() });

/** All tables, for the test that checks the schema against the migrated database. */
export const allTables = {
  profiles, preferences, category_ceilings: categoryCeilings, consents, accounts, reported_balances: reportedBalances, cards, statements, debts,
  bills, bill_changes: billChanges, incomes, counterparts, transactions, receivables, installments, conversations, messages, documents, batches, discrepancies,
  proposals, ai_usage: aiUsage, ai_usage_monthly: monthlyAiUsage, idempotency_keys: idempotencyKeys, events, signup_settings: signupSettings, waitlist, admins,
} as const;
