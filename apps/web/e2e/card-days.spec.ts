import { expect, test } from '@playwright/test';
import { BRIEF_URL, seedBrief } from './brief-seed';
import { db, signInAsNewUser } from './support';

let user: string;

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
test.beforeAll(async () => {
  const sql = db();
  user = (await seedBrief(sql, 'e2e00082')).user;
  await sql.end();
});

test('the days of a card with purchases can be corrected, and refused when a paid statement is in the way', async ({ page, context }) => {
  await signInAsNewUser(context, user);
  await page.goto(`${BRIEF_URL}/accounts`);
  await page.getByText('Corrigir os dias de um cartão').click();
  const form = page.getByRole('form', { name: 'Corrigir os dias do cartão' });
  await expect(form.getByLabel('Fecha no dia')).toHaveValue('25');

  await form.getByLabel('Vence no dia').fill('28');
  await form.getByRole('button', { name: 'Corrigir' }).click();
  await expect(form.getByRole('alert')).toContainText('fatura de janeiro de 2027, que já está paga');

  // Closing on the 10th, the purchases from that day on (of the 10th and the 11th) are due one month later.
  await form.getByLabel('Vence no dia').fill('5');
  await form.getByLabel('Fecha no dia').fill('10');
  await form.getByRole('button', { name: 'Corrigir' }).click();
  await expect(form.getByRole('status')).toHaveText('Dias corrigidos. 2 compras mudaram de fatura.');
  await form.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/card-days.png' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  await page.goto(`${BRIEF_URL}/now`);
  await expect(page.getByText(/Fecha quarta, 10 de fevereiro/)).toBeVisible();
});
