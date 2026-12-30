import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { db, signInAsNewUser } from './support';

const USER = 'e2e00000-0000-4000-8000-000000000051';
const NEW_USER = 'e2e00000-0000-4000-8000-000000000052';
const TITLE = 'Deixe o dápé na tela inicial';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36';

/** Without an account the Map leads to the guided first run, and the invite waits until the person is in the app. */
test.beforeAll(async () => {
  const sql = db();
  await sql`insert into auth.users (id, email) values (${USER}, 'install@test.dev') on conflict do nothing`;
  await sql`insert into app.accounts (user_id, name, type) values (${USER}, 'Conta', 'checking')`;
  await sql.end();
});

/** The anonymous Playwright context never receives the real offer, so the test plays the browser's part. */
const offerInstallation = (page: Page) => page.evaluate(() => {
  const prompt = async () => { document.documentElement.dataset['prompted'] = 'yes'; };
  window.dispatchEvent(Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt }));
});

test.describe('on an iPhone', () => {
  test.use({ userAgent: IPHONE, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the steps show up after sign-in and only once, even after Safari clears its storage', async ({ page, context }) => {
    await signInAsNewUser(context, USER);
    await page.goto('/outlook');
    const dialog = page.getByRole('dialog', { name: TITLE });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Adicionar à Tela de Início')).toBeVisible();
    await page.screenshot({ path: 'test-results/install-ios.png' });
    await expect.poll(async () => (await context.cookies()).some((c) => c.name === 'dape-install-shown')).toBe(true);
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(page.getByRole('link', { name: 'Ajustes' })).toBeVisible();
    await expect(dialog).toBeHidden();
  });
});

test.describe('on an iPhone, in a new account', () => {
  test.use({ userAgent: IPHONE, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('passing by Agora on the way to the first access does not use up the only invitation', async ({ page, context }) => {
    await page.goto('/sign-in');
    await signInAsNewUser(context, NEW_USER);
    // What the sign-in form does once the code is right.
    await page.evaluate(() => (window as unknown as { next: { router: { replace: (href: string) => void } } }).next.router.replace('/now'));
    await expect(page).toHaveURL(/\/first-run$/);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect((await context.cookies()).some((c) => c.name === 'dape-install-shown')).toBe(false);
    await page.getByRole('link', { name: 'Terminar depois' }).click();
    await expect(page).toHaveURL(/\/accounts$/);
    await expect(page.getByRole('dialog', { name: TITLE })).toBeVisible();
  });
});

test.describe('on Android', () => {
  test.use({ userAgent: ANDROID, viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true });

  test('the button opens the native installation prompt', async ({ page, context }) => {
    await signInAsNewUser(context, USER);
    await page.goto('/outlook');
    await page.waitForFunction(() => navigator.serviceWorker.getRegistration().then((r) => !!r?.active));
    await expect(page.getByRole('dialog')).toBeHidden();
    await offerInstallation(page);
    await expect(page.getByRole('dialog', { name: TITLE })).toBeVisible();
    await page.screenshot({ path: 'test-results/install-android.png' });
    await page.getByRole('button', { name: 'Adicionar à tela inicial' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-prompted', 'yes');
    await expect(page.getByRole('dialog')).toBeHidden();
  });
});
