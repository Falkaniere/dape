import { expect, test } from '@playwright/test';
import { BRIEF_URL, seedBrief } from './brief-seed';
import { db, signInAsNewUser } from './support';

let user: string;

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
test.beforeAll(async () => {
  const sql = db();
  user = (await seedBrief(sql, 'e2e00094')).user;
  await sql.end();
});

test('a bill changes from a month on; what was paid and the months before stay', async ({ page, context }) => {
  await signInAsNewUser(context, user);
  await page.goto(`${BRIEF_URL}/accounts`);
  await page.getByText('Editar contas a pagar').click();
  await page.getByRole('button', { name: 'Editar Aluguel' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/edit-bill-list.png' });
  await page.getByRole('button', { name: 'Editar Aluguel' }).click();
  const form = page.getByRole('dialog');
  // January is already paid, so the change can only start in February.
  await expect(form.getByLabel('Valor e dia valem a partir de')).toHaveValue('2027-02');
  await form.getByLabel('Valor', { exact: true }).fill('2.800,00');
  await page.screenshot({ path: 'test-results/edit-bill-form.png' });
  await form.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('Conta alterada.')).toBeVisible();
  await expect(page.getByText(/2\.600,00 todo dia 5\. A partir de fevereiro de 2027: R\$\s2\.800,00 todo dia 5/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);

  await page.getByText(/^A pagar em fevereiro/).click();
  await expect(page.getByRole('listitem').filter({ has: page.getByRole('button', { name: 'Já paguei Aluguel' }) })).toContainText('2.800');
  await page.getByText(/^Pagas em janeiro/).click();
  await expect(page.getByRole('listitem').filter({ has: page.getByRole('button', { name: 'Desfazer pagamento de Aluguel' }) })).toContainText('2.600');
});
