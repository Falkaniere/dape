import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { BRIEF_URL } from './brief-seed';
import { db, signInAsNewUser } from './support';

const WITH_CARD = 'e2e00000-0000-4000-8000-000000000040';
const NO_CARD = 'e2e00000-0000-4000-8000-000000000042';

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });

const saved = (page: Page) => page.getByRole('list', { name: 'Já salvo' });

async function answerIncome(page: Page) {
  await page.goto(`${BRIEF_URL}/outlook`);
  await expect(page).toHaveURL(/\/first-run$/);
  await page.getByLabel('Quanto cai na conta').fill('8.488');
  await page.getByLabel('Em que dia do mês').fill('5');
  await page.getByRole('button', { name: 'Salvar renda' }).click();
  await expect(saved(page)).toContainText('R$ 8.488,00 todo dia 5');
  await page.screenshot({ path: 'test-results/first-run-income.png' });
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { name: 'Seu cartão de crédito' })).toBeVisible();
}

async function answerBill(page: Page) {
  await page.getByLabel('O que é').first().fill('Aluguel');
  await page.getByLabel('Valor', { exact: true }).fill('1.400');
  await page.getByLabel('Dia do vencimento').fill('20');
  await page.getByRole('button', { name: 'Salvar conta a pagar' }).click();
  await expect(saved(page)).toContainText('R$ 1.400,00 todo dia 20');
}

test('a new user answers the four steps, with a card, and ends in Agora', async ({ page, context }) => {
  await signInAsNewUser(context, WITH_CARD);
  await answerIncome(page);

  await page.getByLabel('Fecha no dia').fill('25');
  await page.getByLabel('Vence no dia').fill('5');
  await page.screenshot({ path: 'test-results/first-run-card.png' });
  await page.getByRole('button', { name: 'Continuar' }).click();

  await answerBill(page);
  await page.getByText('Tenho empréstimo, carnê ou outra dívida').click();
  const debt = page.getByRole('form', { name: 'Suas dívidas' });
  await debt.getByLabel('O que é').fill('Empréstimo');
  await debt.getByLabel('Valor de cada parcela').fill('310');
  await debt.getByLabel('Quantas parcelas faltam').fill('9');
  await debt.getByLabel('Quando vence a próxima').fill('2027-01-18');
  await debt.getByRole('button', { name: 'Salvar dívida' }).click();
  await expect(saved(page)).toContainText('9 de R$ 310,00');
  await debt.getByLabel('Que tipo de dívida é').selectOption('revolving');
  await debt.getByLabel('Com quem é a dívida').fill('Banco X');
  await debt.getByLabel('Quanto você deve hoje').fill('3.000');
  await debt.getByLabel('Juros por mês (%)').fill('14,5');
  await debt.getByLabel('Quanto você consegue pagar por mês').fill('800');
  await debt.getByRole('button', { name: 'Salvar dívida' }).click();
  await expect(saved(page)).toContainText('R$ 3.000,00 hoje, com juros');
  await page.getByRole('button', { name: 'Remover Banco X' }).click();
  await page.getByRole('button', { name: 'Confirmar remoção de Banco X' }).click();
  await expect(page.getByText('Banco X', { exact: true })).toHaveCount(0);
  await page.screenshot({ path: 'test-results/first-run-bills.png', fullPage: true });

  // Leaving halfway loses nothing: it resumes at the first step still missing.
  await page.goto(`${BRIEF_URL}/first-run`);
  await expect(page.getByRole('heading', { name: 'Quanto você tem hoje?' })).toBeVisible();
  await page.getByLabel('Saldo de hoje de Conta principal').fill('5.000');
  await page.getByRole('button', { name: 'Informar saldo' }).click();
  await expect(page.getByText('R$ 5.000,00')).toBeVisible();
  await page.getByText('Corrigir saldo').click();
  await page.getByLabel('Saldo de hoje de Conta principal').fill('3.000');
  await page.getByRole('button', { name: 'Informar saldo' }).click();
  await expect(page.getByText('R$ 3.000,00')).toBeVisible();
  await page.screenshot({ path: 'test-results/first-run-balance.png' });

  await page.getByRole('link', { name: 'Ver como estou agora' }).click();
  const tour = page.getByRole('dialog');
  await expect(tour).toContainText('Esta é a sua tela principal');
  await expect(tour).toContainText('quanto ainda cabe na fatura');
  await expect(page.getByRole('heading', { level: 2 }).first()).toContainText('Ainda cabem');
  await page.screenshot({ path: 'test-results/first-run-done.png' });
  await page.getByRole('button', { name: 'Pular tour' }).click();
  await expect(page).toHaveURL(/\/now$/);
  await expect(tour).toHaveCount(0);

  const sql = db();
  const [{ n }] = (await sql`select count(*)::int as n from app.installments where user_id = ${WITH_CARD} and due_at >= '2027-01-18'`) as unknown as [{ n: number }];
  expect(n).toBe(9);
  await sql.end();
});

test('who uses no card says so once and Agora answers with how the month ends', async ({ page, context }) => {
  await signInAsNewUser(context, NO_CARD);
  await answerIncome(page);
  await page.getByRole('button', { name: 'Não uso cartão de crédito' }).click();
  await answerBill(page);

  await page.goto(`${BRIEF_URL}/first-run`);
  await expect(page.getByRole('heading', { name: 'Quanto você tem hoje?' })).toBeVisible();
  await page.getByLabel('Saldo de hoje de Conta principal').fill('2.000');
  await page.getByRole('button', { name: 'Informar saldo' }).click();
  await page.getByRole('link', { name: 'Ver como estou agora' }).click();
  // 2.000 today, less the rent of the 20th: the salary of the 5th is already in the balance.
  await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText('Janeiro termina com R$ 600');
  await expect(page.getByRole('dialog')).toContainText('como o mês termina');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/now-no-card.png' });

  await page.getByRole('button', { name: 'Adicionar cartão' }).click();
  await page.getByLabel('Nome do cartão').fill('Nubank');
  await page.getByLabel('Dia que a fatura fecha').fill('25');
  await page.getByLabel('Dia que a fatura vence').fill('5');
  await page.getByRole('button', { name: 'Salvar cartão' }).click();
  await expect(page.getByRole('heading', { level: 2 }).first()).toContainText('Ainda cabem');
});
