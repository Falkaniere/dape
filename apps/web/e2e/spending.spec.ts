import { expect, test } from '@playwright/test';
import { BRIEF_URL, seedBrief } from './brief-seed';
import { db, signInAsNewUser } from './support';

let brief: Awaited<ReturnType<typeof seedBrief>>;
const CEILINGS = { mercado: 1100, restaurantes: 450, transporte: 380, saude: 300, outros: 455, 'Saída planejada do casal': 150 };

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
test.beforeAll(async () => {
  const sql = db();
  brief = await seedBrief(sql, 'e2e00070');
  await sql`insert into app.category_ceilings ${sql(Object.entries(CEILINGS).map(([category, reais]) => ({ user_id: brief.user, category, amount_cents: reais * 100 })))}`;
  await sql.end();
});

test('Gastos shows what weighs, and a purchase can be corrected, classified and undone', async ({ page, context }) => {
  await signInAsNewUser(context, brief.user);
  await page.goto(`${BRIEF_URL}/now`);
  await page.getByRole('link', { name: 'Gastos' }).click();
  const headline = page.getByRole('heading', { level: 1 });
  await expect(headline).toHaveText('Mercado e Comer fora passaram do teto');
  await expect(page.getByText('Gastos R$ 2.512 + parcelas R$ 1.128 + de Irmão R$ 240 = fatura de R$ 3.880 até hoje')).toBeVisible();
  await page.screenshot({ path: 'test-results/spending.png', fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  // A smaller ceiling for "Transporte" puts it above.
  await page.getByRole('button', { name: /^Transporte/ }).click();
  await page.getByLabel('Quanto no máximo por fatura?').fill('200');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(headline).toHaveText('Transporte, Mercado e Comer fora passaram do teto');

  // Correcting replaces the purchase: the total follows.
  await page.getByRole('button', { name: /^Restaurante/ }).click();
  await page.screenshot({ path: 'test-results/spending-row.png' });
  await page.getByRole('button', { name: 'Corrigir' }).click();
  const sheet = page.getByRole('dialog', { name: 'Corrigir lançamento' });
  await sheet.getByLabel('Valor').fill('412');
  await page.screenshot({ path: 'test-results/spending-correct.png' });
  await sheet.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('Corrigido: Restaurante.')).toBeVisible();
  await expect(page.getByText(/= fatura de R\$ 3\.780 até hoje/)).toBeVisible();

  // A category of their own, in place.
  await page.getByRole('searchbox').fill('presente');
  await page.getByRole('button', { name: /^Presente/ }).click();
  await page.getByLabel('Categoria', { exact: true }).selectOption('Nova categoria…');
  await page.getByLabel('Nome da nova categoria').fill('Presentes');
  await page.getByRole('button', { name: 'Usar' }).click();
  await expect(page.getByRole('button', { name: /^Presentes R\$ 340/ })).toBeVisible();

  await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
  await page.getByRole('button', { name: 'Sim, desfazer' }).click();
  await expect(page.getByText('Desfeito: Presente saiu das contas.')).toBeVisible();
  await expect(page.getByText(/= fatura de R\$ 3\.440 até hoje/)).toBeVisible();

  await page.getByRole('button', { name: 'Anotar quando pagar' }).click();
  await page.getByLabel('Quanto entrou').fill('100');
  await page.getByRole('button', { name: 'Anotar pagamento' }).click();
  await expect(page.getByText('Pagou R$ 100 em 13 de janeiro.')).toBeVisible();
  await expect(page.getByText('Ainda falta devolver R$ 140.')).toBeVisible();
  await page.getByRole('searchbox').fill('eletrônicos');
  await page.getByRole('button', { name: /^Loja de eletrônicos/ }).click();
  await expect(page.getByText(/desfaça primeiro o pagamento, em “De Irmão”/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Desfazer', exact: true })).toHaveCount(0);
  await expect(page.getByText(/= fatura de R\$ 3\.440 até hoje/)).toBeVisible();
});
