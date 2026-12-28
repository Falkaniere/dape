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

test('the Map takes the overdue bill from the cash until the user says the balance already had it', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signInAsNewUser(context, USER);
  await page.goto('/map');
  const january = page.getByRole('row', { name: /janeiro de 2027/ });
  // The row is the whole month and stays the same; the position on the chart is what the answer changes.
  const position = page.locator('[data-step="2027-01"] title');
  await expect(january).toContainText('R$ 8.500,00R$ 2.600,00R$ 5.900,00');
  await expect(position).toContainText('R$ 8.900,00');

  await page.getByRole('checkbox', { name: /Aluguel, dia 4/ }).check();
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(january).toContainText('R$ 8.500,00R$ 2.600,00R$ 5.900,00');
  await expect(position).toContainText('R$ 11.500,00');

  await page.getByRole('button', { name: 'Desfazer' }).click();
  await expect(position).toContainText('R$ 8.900,00');

  // The salary came early: it was already in the balance too.
  await page.getByRole('checkbox', { name: /Aluguel/ }).check();
  await page.getByRole('checkbox', { name: /Renda/ }).check();
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(january).toContainText('R$ 8.500,00R$ 2.600,00R$ 5.900,00');
  await expect(position).toContainText('R$ 3.000,00');
  await page.reload();
  await expect(position).toContainText('R$ 3.000,00');
  await expect(page.getByText('O que já passou pelo seu saldo?')).toHaveCount(0);
});
