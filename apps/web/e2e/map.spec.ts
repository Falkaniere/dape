import { expect, test } from '@playwright/test';
import { bank, loginHowNewUser } from './support';

const User = 'e2e00000-0000-4000-8000-000000000036';
const Account = 'e2e00000-0000-4000-8000-0000000036c1';
const Loan = 'e2e00000-0000-4000-8000-0000000036e1';

test.beforeAll(async () => {
  const sql = bank();
  await sql`insert into auth.users (id, email) values (${User}, 'map@test.dev') on conflict do nothing`;
  await sql`insert into app.accounts (id, user_id, name, type) values (${Account}, ${User}, 'Conta corrente', 'checking')`;
  await sql`insert into app.balances_provided (user_id, account_id, date, value_cents) values (${User}, ${Account}, '2026-12-31', 50000)`;
  await sql`insert into app.incomes (user_id, type, value_cents, day, start_date, account_id) values (${User}, 'fixed', 520000, 5, '2027-01-01', ${Account})`;
  for (const [d, v, day] of [['Aluguel', 140000, 5], ['Luz e condomínio', 31000, 18], ['Internet', 10000, 21], ['Escola', 64000, 28]] as const) {
    await sql`insert into app.commitments (user_id, description, value_cents, recurrence, day_due_date, start_date) values (${User}, ${d}, ${v}, 'monthly', ${day}, '2027-01-01')`;
  }
  await sql`insert into app.entries (id, user_id, type, value_cents, value_total_cents, date, account_id, installments) values (${Loan}, ${User}, 'expense', 279000, 279000, '2027-01-01', ${Account}, 9)`;
  const lines = Array.from({ length: 9 }, (_, k) => ({ user_id: User, entry_id: Loan, number: k + 1, total: 9, value_cents: 31000, due_at: `2027-0${k + 1}-10`, period: `2027-0${k + 1}-01` }));
  await sql`insert into app.installments ${sql(lines)}`;
  await sql`update app.preferences set spending_daily_cents = 5000 where user_id = ${User}`;
  await sql.end();
});

test('the Map reproduces golden 01, moving the control does not write and the cash alert shows up', async ({ page, context }) => {
  await loginHowNewUser(context, User);
  await page.goto('/map');
  await expect(page.getByRole('heading', { level: 2 })).toContainText('Você sai do buraco em fevereiro de 2027');
  await expect(page.locator('[data-step]').first()).toBeVisible();
  expect(await page.locator('[data-step]').count()).toBeGreaterThanOrEqual(2);
  await expect(page.getByText('o chão', { exact: true })).toBeVisible();

  const writes: string[] = [];
  page.on('request', (r) => { if (!['GET', 'HEAD'].includes(r.method())) writes.push(`${r.method()} ${r.url()}`); });
  await page.getByRole('slider').fill('300');
  await expect(page.getByRole('heading', { level: 2 })).not.toContainText('fevereiro de 2027');
  await page.getByRole('slider').fill('0');
  await expect(page.getByRole('heading', { level: 2 })).toContainText('janeiro de 2027');
  expect(writes).toEqual([]);
});
