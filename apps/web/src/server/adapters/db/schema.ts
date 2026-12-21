import { bigint, boolean, date, integer, jsonb, pgSchema, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/**
 * Mirror of the migrations (supabase/migrations). The source of truth for RLS, grants, checks and triggers is the SQL:
 * there is no `pgPolicy` here. Money in `bigint` (bigint mode) and civil dates as 'YYYY-MM-DD' strings.
 */
export const app = pgSchema('app');

const money = (name: string) => bigint(name, { mode: 'bigint' });
const dateCivil = (name: string) => date(name, { mode: 'string' });
const instant = (name: string) => timestamp(name, { withTimezone: true, mode: 'string' });

export const typeAccount = app.enum('type_account', ['checking', 'savings', 'money', 'reserve', 'investment']);
export const strategySurplus = app.enum('strategy_surplus', ['avalanche', 'manual_order']);
export const typeEntry = app.enum('type_entry', [
  'expense', 'revenue', 'transfer', 'payment_invoice', 'payment_debt', 'reversal',
]);
export const sourceEntry = app.enum('source_entry', ['manual', 'chat', 'photo', 'pdf', 'ofx', 'csv', 'open_finance']);
export const recurrence = app.enum('recurrence', ['monthly', 'yearly', 'unique']);
export const typeIncome = app.enum('type_income', ['fixed', 'oneOff', 'variable']);
export const roleMessage = app.enum('role_message', ['user', 'assistant', 'system']);
export const statusProposal = app.enum('status_proposal', ['pending', 'confirmed', 'discarded', 'expired']);

export const users = app.table('users', {
  userId: uuid('user_id').primaryKey(),
  nameDisplay: text('name_display'),
  versionData: bigint('version_data', { mode: 'number' }).notNull(),
  createdAt: instant('created_at').notNull(),
});

export const preferences = app.table('preferences', {
  userId: uuid('user_id').primaryKey(),
  strategySurplus: strategySurplus('strategy_surplus').notNull(),
  spendingDailyCents: money('spending_daily_cents').notNull(),
  dateTarget: dateCivil('date_target'),
  limitAiMonthlyMicrousd: money('limit_ai_monthly_microusd').notNull(),
});

export const consents = app.table('consents', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  versionTerms: text('version_terms').notNull(),
  acceptedAt: instant('accepted_at').notNull(),
  revokedAt: instant('revoked_at'),
});

export const accounts = app.table('accounts', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  name: text('name').notNull(),
  type: typeAccount('type').notNull(),
  entersInCash: boolean('enters_in_cash').notNull(),
  entersInPosition: boolean('enters_in_position').notNull(),
  archivedAt: instant('archived_at'),
  createdAt: instant('created_at').notNull(),
});

export const balancesProvided = app.table('balances_provided', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  accountId: uuid('account_id'),
  debtId: uuid('debt_id'),
  date: dateCivil('date').notNull(),
  valueCents: money('value_cents').notNull(),
  source: text('source').notNull(),
  createdAt: instant('created_at').notNull(),
});

export const cards = app.table('cards', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  name: text('name').notNull(),
  dayClosing: integer('day_closing').notNull(),
  dayDueDate: integer('day_due_date').notNull(),
  accountPaymentId: uuid('account_payment_id').notNull(),
  archivedAt: instant('archived_at'),
  createdAt: instant('created_at').notNull(),
});

export const invoices = app.table('invoices', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  cardId: uuid('card_id').notNull(),
  period: dateCivil('period').notNull(),
  closesAt: dateCivil('closes_at').notNull(),
  dueAt: dateCivil('due_at').notNull(),
  totalProvidedCents: money('total_provided_cents'),
  createdAt: instant('created_at').notNull(),
});

export const debts = app.table('debts', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  type: text('type').notNull(),
  creditor: text('creditor').notNull(),
  rateMonthlyPpm: integer('rate_monthly_ppm'),
  paymentPlannedCents: money('payment_planned_cents'),
  dayDueDate: integer('day_due_date'),
  priority: integer('priority').notNull(),
  settledAt: dateCivil('settled_at'),
  createdAt: instant('created_at').notNull(),
});

export const commitments = app.table('commitments', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  description: text('description').notNull(),
  valueCents: money('value_cents').notNull(),
  recurrence: recurrence('recurrence').notNull(),
  dayDueDate: integer('day_due_date').notNull(),
  monthDueDate: integer('month_due_date'),
  start: dateCivil('start_date').notNull(),
  end: dateCivil('end_date'),
  accountId: uuid('account_id'),
  cardId: uuid('card_id'),
  archivedAt: instant('archived_at'),
  createdAt: instant('created_at').notNull(),
});

export const incomes = app.table('incomes', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  type: typeIncome('type').notNull(),
  description: text('description').notNull(),
  valueCents: money('value_cents'),
  floorCents: money('floor_cents'),
  day: integer('day'),
  period: dateCivil('period'),
  start: dateCivil('start_date').notNull(),
  end: dateCivil('end_date'),
  accountId: uuid('account_id').notNull(),
  archivedAt: instant('archived_at'),
  createdAt: instant('created_at').notNull(),
});

export const counterparties = app.table('counterparties', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  nickname: text('nickname').notNull(),
  createdAt: instant('created_at').notNull(),
});

export const entries = app.table('entries', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  type: typeEntry('type').notNull(),
  valueCents: money('value_cents').notNull(),
  valueTotalCents: money('value_total_cents').notNull(),
  date: dateCivil('date').notNull(),
  description: text('description').notNull(),
  category: text('category'),
  accountId: uuid('account_id'),
  cardId: uuid('card_id'),
  accountDestinationId: uuid('account_destination_id'),
  invoiceId: uuid('invoice_id'),
  debtId: uuid('debt_id'),
  commitmentId: uuid('commitment_id'),
  period: dateCivil('period'),
  incomeId: uuid('income_id'),
  receivableId: uuid('receivable_id'),
  reversesId: uuid('reverses_id'),
  idDuplicate: uuid('id_duplicate'),
  installments: integer('installments').notNull(),
  interestPpm: integer('interest_ppm'),
  source: sourceEntry('source').notNull(),
  idExternal: text('id_external'),
  documentId: uuid('document_id'),
  proposalId: uuid('proposal_id'),
  createdAt: instant('created_at').notNull(),
  undoneAt: instant('undone_at'),
});

export const receivable = app.table('receivable', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  counterpartyId: uuid('counterparty_id').notNull(),
  entryId: uuid('entry_id').notNull(),
  valueCents: money('value_cents'),
  dateCombined: dateCivil('date_combined'),
  settledAt: dateCivil('settled_at'),
  createdAt: instant('created_at').notNull(),
});

export const installments = app.table('installments', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  entryId: uuid('entry_id').notNull(),
  number: integer('number').notNull(),
  total: integer('total').notNull(),
  valueCents: money('value_cents').notNull(),
  invoiceId: uuid('invoice_id'),
  dueAt: dateCivil('due_at'),
  period: dateCivil('period').notNull(),
  createdAt: instant('created_at').notNull(),
});

export const chats = app.table('chats', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  createdAt: instant('created_at').notNull(),
});

export const messages = app.table('messages', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  chatId: uuid('chat_id').notNull(),
  role: roleMessage('role').notNull(),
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
  eraseAt: instant('erase_at'),
  erasedAt: instant('erased_at'),
  createdAt: instant('created_at').notNull(),
});

export const batches = app.table('batches', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  documentId: uuid('document_id').notNull(),
  source: text('source').notNull(),
  createdAt: instant('created_at').notNull(),
  decidedAt: instant('decided_at'),
});

export const proposals = app.table('proposals', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  batchId: uuid('batch_id'),
  messageId: uuid('message_id'),
  status: statusProposal('status').notNull(),
  data: jsonb('data').notNull(),
  fieldsMissing: text('fields_missing').array().notNull(),
  suspiciousDuplicateOf: uuid('suspicious_duplicate_of'),
  entryId: uuid('entry_id'),
  expiresAt: instant('expires_at').notNull(),
  createdAt: instant('created_at').notNull(),
});

export const usageAi = app.table('usage_ai', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  route: text('route').notNull(),
  model: text('model').notNull(),
  tokensInput: integer('tokens_input').notNull(),
  tokensOutput: integer('tokens_output').notNull(),
  tokensCacheWrite: integer('tokens_cache_write').notNull(),
  tokensCacheReading: integer('tokens_cache_reading').notNull(),
  costMicrousd: money('cost_microusd').notNull(),
  createdAt: instant('created_at').notNull(),
});

export const usageAiMonthly = app.table('usage_ai_monthly', {
  userId: uuid('user_id').notNull(),
  month: dateCivil('month').notNull(),
  reservedMicrousd: money('reserved_microusd').notNull(),
  spendingMicrousd: money('spending_microusd').notNull(),
});

export const idempotency = app.table('idempotency', {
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

/** All tables, for the test that checks the schema against the migrated database. */
export const allTables = {
  users, preferences, consents, accounts, balances_provided: balancesProvided, cards, invoices, debts,
  commitments, incomes, counterparties, entries, receivable: receivable, installments, chats, messages, documents, batches,
  proposals, usage_ai: usageAi, usage_ai_monthly: usageAiMonthly, idempotency, events,
} as const;
