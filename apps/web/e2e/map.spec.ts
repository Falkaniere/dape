import { expect, test } from '@playwright/test';
import { db, signInAsNewUser } from './support';

const USER = 'e2e00000-0000-4000-8000-000000000036';
const ACCOUNT = 'e2e00000-0000-4000-8000-0000000036c1';
const LOAN = 'e2e00000-0000-4000-8000-0000000036e1';

test.beforeAll(async () => {
  const sql = db();
  await sql`insert into auth.users (id, email) values (${USER}, 'mapa@test.dev') on conflict do nothing`;
  await sql`insert into app.accounts (id, user_id, name, type) values (${ACCOUNT}, ${USER}, 'Conta corrente', 'checking')`;
  await sql`insert into app.reported_balances (user_id, account_id, date, amount_cents) values (${USER}, ${ACCOUNT}, '2026-12-31', 50000)`;
  await sql`insert into app.incomes (user_id, type, amount_cents, day, start_date, account_id) values (${USER}, 'fixed', 520000, 5, '2027-01-01', ${ACCOUNT})`;
  for (const [d, v, day] of [['Aluguel', 140000, 5], ['Luz e condomínio', 31000, 18], ['Internet', 10000, 21], ['Escola', 64000, 28]] as const) {
    await sql`insert into app.bills (user_id, description, amount_cents, recurrence, due_day, start_date) values (${USER}, ${d}, ${v}, 'monthly', ${day}, '2027-01-01')`;
  }
  await sql`insert into app.transactions (id, user_id, type, amount_cents, total_amount_cents, date, account_id, installments) values (${LOAN}, ${USER}, 'expense', 279000, 279000, '2027-01-01', ${ACCOUNT}, 9)`;
  const lines = Array.from({ length: 9 }, (_, k) => ({ user_id: USER, transaction_id: LOAN, number: k + 1, total: 9, amount_cents: 31000, due_at: `2027-0${k + 1}-10`, reference_month: `2027-0${k + 1}-01` }));
  await sql`insert into app.installments ${sql(lines)}`;
  await sql`update app.preferences set daily_spending_cents = 5000 where user_id = ${USER}`;
  await sql.end();
});

test('the Map reproduces golden 01, moving the control does not write and the cash alert shows up', async ({ page, context }) => {
  await signInAsNewUser(context, USER);
  await page.goto('/map');
  await expect(page.getByRole('heading', { level: 2 })).toContainText('Você sai do buraco em fevereiro');
  await expect(page.getByText(/^Fevereiro de 2027\. Faltam/)).toBeVisible();
  await expect(page.getByRole('link', { name: /Próxima conta: Aluguel, hoje/ })).toBeVisible();
  await expect(page.locator('[data-step]').first()).toBeVisible();
  expect(await page.locator('[data-step]').count()).toBeGreaterThanOrEqual(2);
  await expect(page.getByText('o chão', { exact: true })).toBeVisible();

  const writes: string[] = [];
  page.on('request', (r) => { if (!['GET', 'HEAD'].includes(r.method())) writes.push(`${r.method()} ${r.url()}`); });
  await page.getByRole('slider').fill('300');
  await expect(page.getByRole('heading', { level: 2 })).not.toContainText('em fevereiro');
  await page.getByRole('slider').fill('0');
  await expect(page.getByRole('heading', { level: 2 })).toContainText('em janeiro');
  expect(writes).toEqual([]);
});
