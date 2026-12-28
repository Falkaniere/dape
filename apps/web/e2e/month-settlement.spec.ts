import { expect, test } from '@playwright/test';
import { db, signInAsNewUser } from './support';

const USER = 'e2e00000-0000-4000-8000-000000000050';
const ACCOUNT = 'e2e00000-0000-4000-8000-0000000050c1';

test.beforeAll(async () => {
  const sql = db();
  await sql`insert into auth.users (id, email) values (${USER}, 'acerto@test.dev') on conflict do nothing`;
  await sql`insert into app.accounts (id, user_id, name, type) values (${ACCOUNT}, ${USER}, 'Conta corrente', 'checking')`;
  await sql`insert into app.reported_balances (user_id, account_id, date, amount_cents) values (${USER}, ${ACCOUNT}, '2027-01-05', 300000)`;
  await sql`insert into app.incomes (user_id, type, amount_cents, day, start_date, account_id) values (${USER}, 'fixed', 850000, 30, '2027-01-05', ${ACCOUNT})`;
  await sql`insert into app.bills (user_id, description, amount_cents, recurrence, due_day, start_date) values (${USER}, 'Aluguel', 260000, 'monthly', 4, '2027-01-05')`;
  await sql.end();
});

test('the outlook takes the overdue bill from the cash until the user says the balance already had it', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signInAsNewUser(context, USER);
  await page.goto('/outlook');
  const january = page.getByRole('row', { name: /^Janeiro/ });
  await expect(january).toContainText('8.5002.6008.900');

  await page.getByRole('checkbox', { name: /Aluguel, dia 4/ }).check();
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(january).toContainText('8.5002.60011.500');

  await page.getByRole('button', { name: 'Desfazer' }).click();
  await expect(january).toContainText('8.900');

  // The salary came early: it was already in the balance too.
  await page.getByRole('checkbox', { name: /Aluguel/ }).check();
  await page.getByRole('checkbox', { name: /Renda/ }).check();
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(january).toContainText('8.5002.6003.000');
  await page.reload();
  await expect(january).toContainText('3.000');
  await expect(page.getByText('O que já passou pelo seu saldo?')).toHaveCount(0);
});
