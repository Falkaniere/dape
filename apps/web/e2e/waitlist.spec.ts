import { expect, test } from '@playwright/test';
import { db, signInAsNewUser } from './support';

const ADMIN = 'e2e00000-0000-4000-8000-0000000000a1';
const OTHER = 'e2e00000-0000-4000-8000-0000000000a2';
const setInviteOnly = async (on: boolean) => {
  const sql = db();
  await sql`update app.signup_settings set invite_only = ${on}`;
  await sql.end();
};

// The other specs create users as they go.
test.afterEach(() => setInviteOnly(false));

test('a visitor joins the list, the admin lets them in, and only then the account can be created', async ({ page, context }) => {
  await signInAsNewUser(context, ADMIN);
  const session = await context.cookies();
  await context.clearCookies();
  const sql = db();
  await sql`insert into app.admins values (${ADMIN}) on conflict do nothing`;
  await setInviteOnly(true);
  const signUp = () => sql`insert into auth.users (id, email) values (gen_random_uuid(), 'fila@exemplo.com')`;

  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Em breve');
  await page.getByLabel('Seu e-mail').fill('Fila@exemplo.com');
  await page.getByRole('button', { name: 'Entrar na lista' }).click();
  await expect(page.getByText('Pronto, você está na lista.')).toBeVisible();
  await expect(signUp()).rejects.toThrow('signup requires an invitation');

  await context.addCookies(session);
  await page.goto('/settings');
  await page.getByRole('link', { name: 'Abrir a lista' }).click();
  await page.getByRole('button', { name: 'Liberar acesso de fila@exemplo.com' }).click();
  await expect(page.getByRole('link', { name: 'Avisar fila@exemplo.com por e-mail' })).toBeVisible();
  await signUp();
  await page.reload();
  await expect(page.getByText('fila@exemplo.com')).toHaveCount(0);
  await sql.end();
});

test('by invitation only, the sign-in screen leads to the waitlist and to the policy', async ({ page }) => {
  await setInviteOnly(true);
  await page.goto('/sign-in');
  await expect(page.getByRole('heading', { name: 'Entre no dápé' })).toBeVisible();
  await page.getByRole('link', { name: 'Ainda não tenho convite' }).click();
  await page.getByRole('link', { name: 'Política de privacidade' }).click();
  await expect(page.getByText('Lista de espera.')).toBeVisible();
});

test('the list does not exist for an ordinary user', async ({ page, context }) => {
  await signInAsNewUser(context, OTHER);
  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: 'Ajustes' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Abrir a lista' })).toHaveCount(0);
  expect((await page.goto('/invites'))?.status()).toBe(404);
});
