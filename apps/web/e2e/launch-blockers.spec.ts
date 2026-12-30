import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { BRIEF_URL, seedBrief } from './brief-seed';
import { db, signInAsNewUser } from './support';

const SHORT = 'e2e00000-0000-4000-8000-000000000091';
let brief: Awaited<ReturnType<typeof seedBrief>>;

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
test.beforeAll(async () => {
  const sql = db();
  brief = await seedBrief(sql, 'e2e00090');
  const [account, card] = ['e2e00000-0000-4000-8000-0000000091c1', 'e2e00000-0000-4000-8000-0000000091c2'];
  await sql`insert into auth.users (id, email) values (${SHORT}, 'mes-curto@test.dev') on conflict do nothing`;
  await sql`insert into app.accounts (id, user_id, name, type) values (${account}, ${SHORT}, 'Conta', 'checking')`;
  await sql`insert into app.cards (id, user_id, name, closing_day, due_day, payment_account_id) values (${card}, ${SHORT}, 'Nubank', 25, 5, ${account})`;
  await sql`insert into app.reported_balances (user_id, account_id, date, amount_cents) values (${SHORT}, ${account}, '2027-01-13', 20000)`;
  await sql`insert into app.incomes (user_id, type, amount_cents, day, start_date, account_id) values (${SHORT}, 'fixed', 500000, 5, '2026-01-01', ${account})`;
  await sql`insert into app.bills (user_id, description, amount_cents, recurrence, due_day, start_date) values (${SHORT}, 'Aluguel', 80000, 'monthly', 20, '2027-01-01')`;
  await sql.end();
});

async function record(page: Page, expense: { amount: string; description: string; paymentMethod: string }) {
  await page.getByRole('button', { name: 'Lançar gasto' }).first().click();
  const sheet = page.getByRole('dialog', { name: 'Lançar gasto' });
  await sheet.getByLabel('Valor').fill(expense.amount);
  await sheet.getByLabel('O que foi').fill(expense.description);
  await sheet.getByLabel('Conta ou cartão').selectOption({ label: expense.paymentMethod });
  await sheet.getByRole('button', { name: 'Salvar' }).click();
  return sheet;
}

test('a registered bill recorded as an expense asks first, and "é esse" pays the bill instead of counting twice', async ({ page, context }) => {
  await signInAsNewUser(context, brief.user);
  await page.goto(`${BRIEF_URL}/now`);
  const headline = page.getByRole('heading', { level: 2 }).first();
  await expect(headline).toHaveText('Ainda cabem R$ 323 nesta fatura');
  const sheet = await record(page, { amount: '245', description: 'Conta de luz', paymentMethod: 'Conta corrente' });
  await expect(sheet.getByText(/Você já cadastrou/)).toContainText('Luz, de R$ 245, para 15 de janeiro. É esse pagamento?');
  await page.screenshot({ path: 'test-results/registry-question.png' });
  await sheet.getByRole('button', { name: 'Sim, é esse' }).click();
  await expect(sheet.getByText(/^Salvei/)).toBeVisible();
  await expect(sheet.getByText(/fica como está/)).toContainText('informado em 13/01/2027');
  await page.screenshot({ path: 'test-results/balance-note.png' });

  const sql = db();
  const rows = await sql`select b.description, t.reference_month::text as month from app.transactions t join app.bills b on b.id = t.bill_id where t.user_id = ${brief.user} and t.description = 'Conta de luz'`;
  await sql.end();
  expect(rows).toEqual([{ description: 'Luz', month: '2027-01-01' }]);
});

test('Agora says that the month ends below zero even when the next statement fits', async ({ page, context }) => {
  await signInAsNewUser(context, SHORT);
  await page.goto(`${BRIEF_URL}/now`);
  await expect(page.getByText('Vai faltar dinheiro em janeiro')).toBeVisible();
  await expect(page.getByText(/O mês termina em/)).toContainText('−R$ 600');
  await expect(page.getByText('Se continuar assim, fica dentro do teto')).toBeHidden();
  await page.screenshot({ path: 'test-results/now-month-shortfall.png' });
});

test('Ajustes offers to sign out, and once the session ends the API says so', async ({ page, context }) => {
  await signInAsNewUser(context, SHORT);
  await page.goto(`${BRIEF_URL}/settings`);
  await expect(page.getByText(`Você entrou com ${SHORT}@test.dev.`)).toBeVisible();
  const signOut = page.getByRole('button', { name: 'Sair da conta' });
  await signOut.scrollIntoViewIfNeeded();
  await expect(signOut).toBeEnabled();
  await page.screenshot({ path: 'test-results/sign-out.png' });
  // The click needs the Supabase address in the build, which the e2e build does not have (sign-out.test.tsx, supabase-authenticator.test.ts).
  await context.clearCookies();
  const reply = await page.request.post(`${BRIEF_URL}/api/transactions`, { data: {} });
  expect(reply.status()).toBe(401);
  expect(await reply.json()).toMatchObject({ error: { message: 'Sua sessão terminou. Entre de novo para continuar.' } });
});
