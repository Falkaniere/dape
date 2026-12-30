import { expect, test } from '@playwright/test';
import { BRIEF_URL, seedBrief } from './brief-seed';
import { db, signInAsNewUser } from './support';

let user: string;

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
test.beforeAll(async () => {
  const sql = db();
  const brief = await seedBrief(sql, 'e2e00081');
  user = brief.user;
  // The app was already in use in December, and nobody said the statement of that month was paid.
  await sql`insert into app.reported_balances (user_id, account_id, date, amount_cents) values (${user}, ${brief.account}, '2026-12-01', 100000)`;
  await sql`update app.transactions set undone_at = now() where user_id = ${user} and type = 'statement_payment' and date = '2026-12-07'`;
  await sql.end();
});

test('a statement of a month that is over stays owed until it is paid, and so does the rest of a partial payment', async ({ page, context }) => {
  await signInAsNewUser(context, user);
  await page.goto(`${BRIEF_URL}/now`);
  await expect(page.getByText(/^Fatura vencida, 7 dez/)).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /venceu em 7 de dezembro.*3\.417,75/ })).toBeVisible();
  await page.screenshot({ path: 'test-results/late-statement-now.png', fullPage: true });

  await page.goto(`${BRIEF_URL}/accounts`);
  const row = page.getByRole('listitem').filter({ hasText: 'Venceu em 7 de dezembro' });
  await expect(row).toContainText('R$ 3.417,75');
  await row.getByRole('button').click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Quanto você pagou').fill('3.000');
  await expect(form.getByRole('radio', { name: 'Paguei só uma parte' })).toBeChecked();
  await expect(form.getByText(/^Ficam R\$ 417,75 em aberto/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  await page.screenshot({ path: 'test-results/late-statement-partial.png' });
  await form.getByRole('button', { name: 'Já paguei' }).click();
  await expect(row).toContainText('Você já pagou R$ 3.000, falta esse valor');

  await row.getByRole('button').click();
  await page.screenshot({ path: 'test-results/late-statement-rest.png' });
  await form.getByRole('button', { name: 'Não falta mais nada nesta fatura' }).click();
  await expect(row).toHaveCount(0);
  await page.getByRole('status').getByRole('button', { name: 'Desfazer' }).click();
  await expect(row).toContainText('R$ 417,75');
});
