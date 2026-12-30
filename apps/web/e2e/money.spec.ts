import { expect, test } from '@playwright/test';
import { BRIEF_URL, seedBrief } from './brief-seed';
import { db, signInAsNewUser } from './support';

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });

test('Seu dinheiro shows the balance and the reserve apart; taking from the reserve asks first', async ({ page, context }) => {
  const sql = db();
  const { user } = await seedBrief(sql, 'e2e00075');
  await sql.end();
  await signInAsNewUser(context, user);
  await page.goto(`${BRIEF_URL}/now`);
  await page.getByRole('link', { name: 'Saldo hoje R$ 1.245' }).click();
  const headline = page.getByRole('heading', { level: 2 }).first();
  await expect(headline).toHaveText('R$ 1.245 na conta hoje');
  await expect(page.getByText('Depois de pagar Luz e Internet, janeiro termina com R$ 815.')).toBeVisible();
  const reserve = page.getByRole('region', { name: 'Reserva' });
  await expect(reserve).toContainText('R$ 3.000 de R$ 5.100');
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Agora' })).toHaveAttribute('aria-current', 'page');
  await page.screenshot({ path: 'test-results/your-money.png' });

  await page.getByRole('button', { name: 'Atualizar saldo' }).click();
  await page.getByLabel('Qual conta').selectOption({ label: 'Reserva' });
  await page.getByLabel('Saldo de hoje de Reserva').fill('2.500');
  await page.getByRole('button', { name: 'Informar saldo' }).click();
  await expect(page.getByRole('group', { name: 'Tirar R$ 500 da reserva?' })).toContainText('O novo saldo dela será R$ 2.500.');
  await page.screenshot({ path: 'test-results/reserve-asks.png' });
  await page.getByRole('button', { name: 'Tirar da reserva' }).click();
  await expect(reserve).toContainText('R$ 2.500 de R$ 5.100');
  await expect(headline).toHaveText('R$ 1.245 na conta hoje');

  await reserve.getByRole('button', { name: 'Usar ou guardar na reserva' }).click();
  const sheet = page.getByRole('dialog', { name: 'Usar ou guardar na reserva' });
  await sheet.getByLabel('Valor, em reais').fill('400');
  await expect(sheet.getByRole('row', { name: /Reserva fica com/ })).toContainText('R$ 2.100');
  await expect(sheet.getByRole('row', { name: /Conta fica com/ })).toContainText('R$ 1.645');
  await page.screenshot({ path: 'test-results/reserve-move.png' });
  await sheet.getByRole('button', { name: 'Confirmar' }).click();
  await expect(reserve).toContainText('R$ 2.100 de R$ 5.100');
  await expect(headline).toHaveText('R$ 1.645 na conta hoje');

  await page.goto(`${BRIEF_URL}/reserve`);
  await expect(page).toHaveURL(/\/money$/);
});
