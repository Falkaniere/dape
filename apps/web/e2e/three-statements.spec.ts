import { expect, test } from '@playwright/test';
import { TERMS_VERSION } from '../src/server/use-cases/ai/usage-control';
import { db, signInAsNewUser } from './support';

const USER = 'e2e00095-0000-4000-8000-000000000001';
const ACCOUNT = 'e2e00095-0000-4000-8000-0000000000c1';
const CARD = 'e2e00095-0000-4000-8000-0000000000c2';

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });

/** As the reading leaves them, in the order they were sent: the newest first. The same plan is on the three. */
const STATEMENTS = [
  { month: '2026-12', before: '2026-11', groceries: 62000, food: 31000, installment: 5 },
  { month: '2026-11', before: '2026-10', groceries: 58000, food: 24000, installment: 4 },
  { month: '2026-10', before: '2026-09', groceries: 70000, food: 28000, installment: 3 },
];

test.beforeAll(async () => {
  const sql = db();
  await sql`insert into auth.users (id, email) values (${USER}, 'tres@test.dev') on conflict do nothing`;
  await sql`insert into app.accounts (id, user_id, name, type) values (${ACCOUNT}, ${USER}, 'Conta corrente', 'checking')`;
  await sql`insert into app.cards (id, user_id, name, closing_day, due_day, payment_account_id) values (${CARD}, ${USER}, 'Visa', 3, 10, ${ACCOUNT})`;
  await sql`insert into app.reported_balances (user_id, account_id, date, amount_cents) values (${USER}, ${ACCOUNT}, '2026-09-20', 100000), (${USER}, ${ACCOUNT}, '2027-01-05', 300000)`;
  await sql`insert into app.incomes (user_id, type, amount_cents, day, start_date, account_id) values (${USER}, 'fixed', 500000, 5, '2026-09-01', ${ACCOUNT})`;
  await sql`insert into app.consents (user_id, terms_version) values (${USER}, ${TERMS_VERSION})`;
  for (const [i, s] of STATEMENTS.entries()) {
    const [document, batch] = [`e2e00095-0000-4000-8000-0000000000d${i}`, `e2e00095-0000-4000-8000-0000000000e${i}`];
    await sql`insert into app.documents (id, user_id, path, mime, bytes, sha256, status, delete_at)
      values (${document}, ${USER}, ${`${USER}/${document}`}, 'application/pdf', 10, ${String(i + 1).repeat(64)}, 'processed', now() + interval '7 days')`;
    await sql`insert into app.batches (id, user_id, document_id, source, created_at) values (${batch}, ${USER}, ${document}, 'pdf', now() + ${i} * interval '1 second')`;
    const lines = [
      ['Supermercado', s.groceries, `${s.before}-20`, 'mercado', null],
      ['Restaurante', s.food, `${s.before}-05`, 'restaurantes', null],
      ['Netflix', 3990, `${s.before}-06`, 'lazer', null],
      ['Loja Parc', 12000, '2026-07-15', 'compras', { number: s.installment, total: 10 }],
    ] as const;
    for (const [n, [description, amount, date, category, documentInstallment]] of lines.entries()) {
      const data = {
        type: 'expense', amount, totalAmount: amount, description, date, paymentMethodId: null, paymentMethodType: null, destinationId: null,
        installments: 1, interestPpm: null, category, reversedId: null, linkId: null, linkType: null, nicknameCounterpart: null, source: 'pdf',
        kind: 'transaction', transactionProposalId: null, documentInstallment, statementMonth: s.month,
      };
      await sql`insert into app.proposals (user_id, batch_id, data, missing_fields, created_at) values (${USER}, ${batch}, ${sql.json(data)}, ${['paymentMethod']}, now() + ${n} * interval '1 millisecond')`;
    }
  }
  await sql.end();
});

test('reviews 3 statements from the oldest, asks which were paid and shows the patterns in the Conversa', async ({ page, context }) => {
  await signInAsNewUser(context, USER);
  await page.goto('/chat');
  await page.getByRole('button', { name: 'Enviar foto, PDF ou planilha' }).click();
  await page.screenshot({ path: 'test-results/statements-chat.png' });
  await page.getByRole('link', { name: 'Enviar as 3 últimas faturas' }).click();
  await expect(page.getByText('Você tem 3 faturas lidas que falta conferir.')).toBeVisible();
  await page.screenshot({ path: 'test-results/statements-start.png', fullPage: true });

  await page.getByRole('button', { name: 'Continuar a conferência' }).click();
  await page.getByRole('button', { name: /^Usar Visa/ }).click();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('Li 4 linhas da fatura de outubro');
  await page.getByRole('button', { name: 'Trocar categoria de Supermercado: Mercado' }).click();
  await page.screenshot({ path: 'test-results/statements-review.png', fullPage: true });
  await page.getByRole('button', { name: 'Anotar 4 lançamentos' }).click();
  await page.getByRole('button', { name: 'Conferir a fatura de novembro' }).click();
  // Read in an earlier visit, they do not say which card they are from: it is asked again.
  await page.getByRole('button', { name: /^Usar Visa/ }).click();
  // The installment is already recorded by the October statement: it starts unchecked.
  await page.getByRole('button', { name: 'Anotar 3 lançamentos' }).click();
  await page.screenshot({ path: 'test-results/statements-next.png', fullPage: true });
  await page.getByRole('button', { name: 'Conferir a fatura de dezembro' }).click();
  await page.getByRole('button', { name: /^Usar Visa/ }).click();
  await page.getByRole('button', { name: 'Anotar 3 lançamentos' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();

  await expect(page.getByRole('heading', { name: 'Quais destas você já pagou?' })).toBeVisible();
  for (const box of await page.getByRole('checkbox').all()) await expect(box).not.toBeChecked();
  await page.screenshot({ path: 'test-results/statements-payment.png', fullPage: true });
  for (const box of await page.getByRole('checkbox').all()) await box.check();
  await page.getByRole('button', { name: 'Já paguei estas 3' }).click();

  await expect(page).toHaveURL('/chat');
  await expect(page.getByText('Faturas de outubro, novembro e dezembro (Visa):')).toBeVisible();
  await expect(page.getByText(/Aparece nas 3 com valor parecido: Netflix/)).toBeVisible();
  await page.screenshot({ path: 'test-results/statements-result.png' });

  const sql = db();
  const installments = await sql`select number::int as n from app.installments where user_id = ${USER} and total = 10 order by 1`;
  const payments = await sql`select date::text as d from app.transactions where user_id = ${USER} and type = 'statement_payment' order by 1`;
  await sql.end();
  expect(installments.map((x) => x['n'])).toEqual([3, 4, 5, 6, 7, 8, 9, 10]);
  expect(payments).toHaveLength(3);
});
