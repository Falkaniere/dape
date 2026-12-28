import { expect, test } from '@playwright/test';
import { db, signInAsNewUser } from './support';

const USER = 'e2e00000-0000-4000-8000-000000000040';

test('a new user goes through the guided steps and gets the answer of Agora', async ({ page, context }) => {
  await signInAsNewUser(context, USER);
  await page.goto('/outlook');
  await expect(page).toHaveURL(/\/first-run$/);

  await page.getByLabel('Quanto cai na conta').fill('5.200');
  await page.getByLabel('Em que dia do mês').fill('5');
  await page.getByRole('button', { name: 'Salvar renda' }).click();
  await expect(page.getByRole('list', { name: 'Já salvo' })).toContainText('R$ 5.200,00 todo dia 5');
  await page.getByRole('button', { name: 'Continuar' }).click();

  await page.getByLabel('O que é').fill('Empréstimo');
  await page.getByLabel('Valor de cada parcela').fill('310');
  await page.getByLabel('Quantas parcelas faltam').fill('9');
  await page.getByLabel('Quando vence a próxima').fill('2027-01-10');
  await page.getByRole('button', { name: 'Salvar dívida' }).click();
  await expect(page.getByRole('list', { name: 'Já salvo' })).toContainText('9 de R$ 310,00');

  await page.getByLabel('Que tipo de dívida é').selectOption('revolving');
  await page.getByLabel('Com quem é a dívida').fill('Banco X');
  await page.getByLabel('Quanto você deve hoje').fill('3.000');
  await page.getByLabel('Juros por mês (%)').fill('14,5');
  await page.getByLabel('Quanto você consegue pagar por mês').fill('800');
  await page.getByRole('button', { name: 'Salvar dívida' }).click();
  await expect(page.getByRole('list', { name: 'Já salvo' })).toContainText('R$ 3.000,00 hoje, com juros');
  await page.getByRole('button', { name: 'Remover Banco X' }).click();
  await page.getByRole('button', { name: 'Confirmar remoção de Banco X' }).click();
  await expect(page.getByText('Banco X', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Continuar' }).click();

  await page.getByLabel('O que é').fill('Aluguel');
  await page.getByLabel('Valor').fill('1.400');
  await page.getByLabel('Dia do vencimento').fill('10');
  await page.getByRole('button', { name: 'Salvar conta a pagar' }).click();
  await expect(page.getByRole('list', { name: 'Já salvo' })).toContainText('R$ 1.400,00 todo dia 10');

  // Leaving halfway loses nothing: it resumes at the first step still missing.
  await page.goto('/first-run');
  await expect(page.getByRole('heading', { name: 'Quanto você tem hoje?' })).toBeVisible();
  await page.getByLabel('Saldo de hoje de Conta principal').fill('5.000');
  await page.getByRole('button', { name: 'Informar saldo' }).click();
  await expect(page.getByText('R$ 5.000,00')).toBeVisible();
  await page.getByText('Corrigir saldo').click();
  await page.getByLabel('Saldo de hoje de Conta principal').fill('500');
  await page.getByRole('button', { name: 'Informar saldo' }).click();
  await expect(page.getByText('R$ 500,00')).toBeVisible();

  await page.getByRole('link', { name: 'Ver como estou agora' }).click();
  await expect(page).toHaveURL(/\/now$/);
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('Falta o seu cartão para saber quanto cabe');

  const sql = db();
  const [{ n }] = (await sql`select count(*)::int as n from app.installments where user_id = ${USER} and due_at >= '2027-01-10'`) as unknown as [{ n: number }];
  expect(n).toBe(9);
  await sql.end();
});
