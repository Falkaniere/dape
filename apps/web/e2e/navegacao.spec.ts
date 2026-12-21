import { expect, test } from '@playwright/test';

test('em /comeco, "Montar meu mapa" leva a /entrar sem sessão', async ({ page }) => {
  await page.goto('/comeco');
  await page.getByRole('link', { name: 'Montar meu mapa' }).click();
  await expect(page).toHaveURL(/\/entrar$/);
  await expect(page.getByRole('heading', { name: 'Comece seu mapa' })).toBeVisible();
  await expect(page.getByLabel('Seu e-mail')).toBeVisible();
});

test('sem sessão, uma página do app redireciona para /entrar', async ({ page }) => {
  await page.goto('/mapa');
  await expect(page).toHaveURL(/\/entrar$/);
});

test('sem sessão, a API responde 401', async ({ request }) => {
  const r = await request.get('/api/mapa');
  expect(r.status()).toBe(401);
});

test('o manifest é servido e o service worker não cacheia /api', async ({ request }) => {
  const manifest = await request.get('/manifest.webmanifest');
  expect(manifest.ok()).toBe(true);
  const sw = await (await request.get('/sw.js')).text();
  expect(sw).toContain('/api');
});

test('o app é instalável (sem erros de instalabilidade no Chromium)', async ({ page }) => {
  await page.goto('/comeco');
  await page.waitForFunction(() => navigator.serviceWorker.getRegistration().then((r) => !!r?.active));
  const cdp = await page.context().newCDPSession(page);
  const { installabilityErrors } = (await cdp.send('Page.getInstallabilityErrors')) as { installabilityErrors: { errorId: string }[] };
  // O contexto do Playwright é anônimo: "in-incognito" é esperado e não conta.
  expect(installabilityErrors.map((e) => e.errorId).filter((id) => id !== 'in-incognito')).toEqual([]);
});
