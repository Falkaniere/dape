import { expect, test } from '@playwright/test';
import { BRIEF_URL, seedBrief } from './brief-seed';
import { db, signInAsNewUser } from './support';

let brief: Awaited<ReturnType<typeof seedBrief>>;

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
test.beforeAll(async () => {
  const sql = db();
  brief = await seedBrief(sql, 'e2e00071');
  await sql.end();
});

test('Projeção shows when the money runs out and what makes up each month, without scrolling sideways', async ({ page, context }) => {
  await signInAsNewUser(context, brief.user);
  // The address of the old Map, still in installed shortcuts.
  await page.goto(`${BRIEF_URL}/map`);
  await expect(page).toHaveURL(/\/outlook$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('O dinheiro acaba em fevereiro');
  const february = page.getByRole('row', { name: /^Fevereiro/ });
  await expect(february).toContainText('8.48810.192,75−889,75');
  await expect(page.getByRole('row')).toHaveCount(13);
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(await overflow()).toBe(0);
  await page.screenshot({ path: 'test-results/outlook.png', fullPage: true });

  await february.click();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('Fevereiro: saem R$ 10.192,75');
  await expect(page.getByText('Outros gastos do cartão, no ritmo atual estimativa')).toBeInViewport();
  await expect(page.getByText('Fevereiro, acaba')).toBeAttached();
  await page.locator('[data-layout=phone] [data-step="2027-06"]').click();
  await expect(page.getByRole('heading', { level: 2 })).toContainText('Junho: saem');

  // Long amounts with cents still fit.
  const sql = db();
  await sql`update app.incomes set amount_cents = 12345678 where user_id = ${brief.user}`;
  await sql.end();
  await page.reload();
  await expect(february).toContainText('123.456,78');
  expect(await overflow()).toBe(0);
});
