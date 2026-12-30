import { expect, test } from '@playwright/test';
import { BRIEF_URL, seedBrief } from './brief-seed';
import { db, signInAsNewUser } from './support';

let brief: Awaited<ReturnType<typeof seedBrief>>;

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
test.beforeAll(async () => {
  const sql = db();
  brief = await seedBrief(sql, 'e2e00072');
  await sql.end();
});

test('Contas shows what is due and what ends, and a payment can be recorded and undone', async ({ page, context }) => {
  await signInAsNewUser(context, brief.user);
  await page.goto(`${BRIEF_URL}/accounts`);
  const title = page.getByRole('heading', { level: 1 });
  await expect(title).toHaveText('R$ 430 ainda vencem em janeiro');
  await expect(page.getByRole('heading', { name: 'A partir de junho, você paga R$ 848 a menos por mês' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  await page.screenshot({ path: 'test-results/bills.png', fullPage: true });

  await page.getByRole('button', { name: 'Já paguei Luz' }).first().click();
  const form = page.getByRole('dialog');
  await expect(form.getByText(/foi informado em 13 de janeiro e fica como está/)).toBeVisible();
  await form.getByLabel('Quanto você pagou').fill('251,30');
  await page.screenshot({ path: 'test-results/bills-payment.png' });
  await form.getByRole('button', { name: 'Já paguei' }).click();
  await expect(page.getByText('Luz: pagamento anotado.')).toBeVisible();
  await expect(title).toHaveText('R$ 185 ainda vencem em janeiro');

  await page.getByText(/^Pagas em janeiro: 5/).click();
  await page.getByRole('button', { name: 'Desfazer pagamento de Luz' }).click();
  await expect(title).toHaveText('R$ 430 ainda vencem em janeiro');

  // Rent of February paid early: it leaves February, not January.
  await page.getByText(/^A pagar em fevereiro/).click();
  await page.getByRole('button', { name: 'Já paguei Aluguel' }).click();
  await form.getByRole('button', { name: 'Já paguei' }).click();
  await expect(page.getByText('Aluguel: pagamento anotado.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Já paguei Aluguel' })).toHaveCount(0);
  const sql = db();
  const [paid] = await sql`select reference_month::text as month, date::text from app.transactions where user_id = ${brief.user} and description = 'Aluguel' and undone_at is null order by created_at desc limit 1`;
  await sql.end();
  expect(paid).toMatchObject({ month: '2027-02-01', date: '2027-01-13' });

  // It can still be undone after a reload, inside the month it is for.
  await page.reload();
  await page.getByText(/^A pagar em fevereiro/).click();
  await page.getByRole('button', { name: 'Desfazer pagamento de Aluguel' }).last().click();
  await expect(page.getByText('Aluguel: pagamento desfeito.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Já paguei Aluguel' }).last()).toBeVisible();
});
