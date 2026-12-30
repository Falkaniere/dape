import { expect, test } from '@playwright/test';
import { BRIEF_URL, seedBrief } from './brief-seed';
import { db, signInAsNewUser } from './support';

const EMPTY = 'e2e00000-0000-4000-8000-000000000061';
let brief: Awaited<ReturnType<typeof seedBrief>>;

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
test.beforeAll(async () => {
  const sql = db();
  brief = await seedBrief(sql, 'e2e00060');
  const account = 'e2e00000-0000-4000-8000-0000000061c1';
  await sql`insert into auth.users (id, email) values (${EMPTY}, 'sem-cartao@test.dev') on conflict do nothing`;
  await sql`insert into app.accounts (id, user_id, name, type) values (${account}, ${EMPTY}, 'Conta corrente', 'checking')`;
  await sql`insert into app.reported_balances (user_id, account_id, date, amount_cents) values (${EMPTY}, ${account}, '2027-01-13', 124500)`;
  await sql`insert into app.incomes (user_id, type, amount_cents, day, start_date, account_id) values (${EMPTY}, 'fixed', 848800, 5, '2026-01-01', ${account})`;
  await sql.end();
});

test('Agora shows how much still fits and an expense above it turns the screen into "acima do teto"', async ({ page, context }) => {
  await signInAsNewUser(context, brief.user);
  await page.goto(`${BRIEF_URL}/now`);
  const headline = page.getByRole('heading', { level: 2 }).first();
  await expect(headline).toHaveText('Ainda cabem R$ 323 nesta fatura');
  await expect(page.getByText('R$ 26,91 por dia até fechar, em 12 dias')).toBeVisible();
  await expect(page.getByText(/No ritmo atual, a fatura passa R\$ 889,75 do teto/)).toContainText('fevereiro termina em −R$ 889,75');
  await page.getByText('Teto da fatura').first().click();
  await expect(page.getByText('Entra em fevereiro')).toBeVisible();
  await page.getByText('Teto da fatura').first().click();
  await page.screenshot({ path: 'test-results/now.png' });

  await page.getByRole('button', { name: 'Lançar gasto' }).click();
  const sheet = page.getByRole('dialog', { name: 'Lançar gasto' });
  await expect(sheet.getByText('Entra na fatura que vence em 5 de fevereiro.')).toBeVisible();
  await expect(sheet.getByLabel('Parcelas (opcional)')).toBeHidden();
  await page.screenshot({ path: 'test-results/now-sheet.png' });
  await sheet.getByText('Mais detalhes: data, categoria, parcelas').click();
  await expect(sheet.getByLabel('Parcelas (opcional)')).toBeVisible();
  await page.screenshot({ path: 'test-results/now-sheet-details.png' });
  await sheet.getByLabel('Valor').fill('730');
  await sheet.getByLabel('O que foi').fill('Loja');
  await sheet.getByRole('button', { name: 'Salvar' }).click();
  await expect(sheet.getByText(/^Salvei/)).toBeVisible();
  await sheet.getByRole('button', { name: 'Fechar' }).click();
  await expect(headline).toHaveText('Passou R$ 407 do teto desta fatura');
  await page.screenshot({ path: 'test-results/now-above.png' });
});

test('without a card, says what is missing and the card is added right there', async ({ page, context }) => {
  await signInAsNewUser(context, EMPTY);
  await page.goto(`${BRIEF_URL}/now`);
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('Falta o seu cartão para saber quanto cabe');
  await page.screenshot({ path: 'test-results/now-missing.png' });
  await page.getByRole('button', { name: 'Adicionar cartão' }).click();
  await page.getByLabel('Nome do cartão').fill('Nubank');
  await page.getByLabel('Dia que a fatura fecha').fill('25');
  await page.getByLabel('Dia que a fatura vence').fill('5');
  await page.getByRole('button', { name: 'Salvar cartão' }).click();
  await expect(page.getByRole('heading', { level: 2 })).toContainText('Ainda cabem');
});
