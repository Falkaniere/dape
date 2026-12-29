import { expect, test } from '@playwright/test';
import { db, signInAsNewUser } from './support';

const USER = 'e2e00000-0000-4000-8000-000000000041';

test('the statement of the card step asks for consent and then for the file, and goes back to the steps when skipped', async ({ page, context }) => {
  await signInAsNewUser(context, USER);
  await page.goto('/first-run/statement');
  await expect(page).toHaveURL(/\/first-run$/);

  const sql = db();
  await sql`insert into app.accounts (user_id, name, type) values (${USER}, 'Conta principal', 'checking')`;
  await sql.end();

  await page.goto('/first-run/statement');
  await page.getByLabel(/Li e aceito/).check();
  await page.getByRole('button', { name: 'Aceitar e continuar' }).click();
  await expect(page.getByLabel('Escolha uma foto ou um PDF')).toBeVisible();
  await page.screenshot({ path: 'test-results/statement.png' });
  await page.getByRole('link', { name: 'Agora não' }).click();
  await expect(page).toHaveURL(/\/first-run\?step=card$/);
  await expect(page.getByRole('heading', { name: 'Seu cartão de crédito' })).toBeVisible();
});
