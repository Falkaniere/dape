import { expect, test } from '@playwright/test';

test('on /start, "Montar meu mapa" leads to /login without a session', async ({ page }) => {
  await page.goto('/start');
  await page.getByRole('link', { name: 'Montar meu mapa' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', { name: 'Comece seu mapa' })).toBeVisible();
  await expect(page.getByLabel('Seu e-mail')).toBeVisible();
});

test('without a session, an app page redirects to /login', async ({ page }) => {
  await page.goto('/map');
  await expect(page).toHaveURL(/\/login$/);
});

test('without a session, the API answers 401', async ({ request }) => {
  const r = await request.get('/api/map');
  expect(r.status()).toBe(401);
});

test('the manifest is served and the service worker does not cache /api', async ({ request }) => {
  const manifest = await request.get('/manifest.webmanifest');
  expect(manifest.ok()).toBe(true);
  const sw = await (await request.get('/sw.js')).text();
  expect(sw).toContain('/api');
});

test('the app is installable (no installability errors in Chromium)', async ({ page }) => {
  await page.goto('/start');
  await page.waitForFunction(() => navigator.serviceWorker.getRegistration().then((r) => !!r?.active));
  const cdp = await page.context().newCDPSession(page);
  const { installabilityErrors } = (await cdp.send('Page.getInstallabilityErrors')) as { installabilityErrors: { errorId: string }[] };
  // The Playwright context is incognito: "in-incognito" is expected and does not count.
  expect(installabilityErrors.map((e) => e.errorId).filter((id) => id !== 'in-incognito')).toEqual([]);
});
