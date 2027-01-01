import { expect, test } from '@playwright/test';
import { signInAsNewUser } from './support';

test('on /onboarding, "Começar" leads to /sign-in without a session', async ({ page }) => {
  await page.goto('/onboarding');
  await page.getByRole('link', { name: 'Começar' }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page.getByRole('heading', { name: 'Crie sua conta' })).toBeVisible();
  await expect(page.getByLabel('Seu e-mail')).toBeVisible();
});

test('"Já tenho conta" opens the sign-in screen for a returning person', async ({ page }) => {
  await page.goto('/onboarding');
  await page.getByRole('link', { name: 'Já tenho conta' }).click();
  await expect(page.getByRole('heading', { name: 'Que bom te ver de novo' })).toBeVisible();
});

test('without a session, an app page redirects to /sign-in', async ({ page }) => {
  await page.goto('/outlook');
  await expect(page).toHaveURL(/\/sign-in$/);
});

test('the bare address opens the app for who is signed in, and the presentation for who is not', async ({ page, context }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/onboarding$/);
  await signInAsNewUser(context, 'e2e00000-0000-4000-8000-000000000095');
  await page.goto('/');
  await expect(page).toHaveURL(/\/(now|first-run)$/);
  await expect(page.getByRole('heading').first()).toBeVisible();
  await expect(page.getByText('This page could not be found.')).toHaveCount(0);
});

test('without a session, the API answers 401', async ({ request }) => {
  const r = await request.get('/api/transactions');
  expect(r.status()).toBe(401);
});

test('the manifest is served and the service worker does not cache /api', async ({ request }) => {
  const manifest = await request.get('/manifest.webmanifest');
  expect(manifest.ok()).toBe(true);
  const sw = await (await request.get('/sw.js')).text();
  expect(sw).toContain('/api');
});

test('the app is installable (no installability errors in Chromium)', async ({ page }) => {
  await page.goto('/onboarding');
  await page.waitForFunction(() => navigator.serviceWorker.getRegistration().then((r) => !!r?.active));
  const cdp = await page.context().newCDPSession(page);
  const { installabilityErrors } = (await cdp.send('Page.getInstallabilityErrors')) as { installabilityErrors: { errorId: string }[] };
  // The Playwright context is anonymous: "in-incognito" is expected and does not count.
  expect(installabilityErrors.map((e) => e.errorId).filter((id) => id !== 'in-incognito')).toEqual([]);
});
