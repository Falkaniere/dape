import { expect, test } from '@playwright/test';
import { BRIEF_URL, seedBrief } from './brief-seed';
import { db, signInAsNewUser } from './support';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
const TITLES = [
  'Esta é a sua tela principal', 'Gastou? Anote aqui', 'Gastos: para onde foi', 'Conversa: escreva do seu jeito', 'Projeção: 12 meses à frente', 'Contas: o que falta pagar',
];
let user: string;

test.beforeAll(async () => {
  const sql = db();
  ({ user } = await seedBrief(sql, 'e2e00083'));
  await sql.end();
});

for (const { name, ...use } of [
  { name: 'phone', viewport: { width: 390, height: 844 }, userAgent: IPHONE, isMobile: true, hasTouch: true },
  { name: 'small-phone', viewport: { width: 320, height: 568 }, userAgent: IPHONE, isMobile: true, hasTouch: true },
  { name: 'landscape', viewport: { width: 667, height: 375 }, userAgent: IPHONE, isMobile: true, hasTouch: true },
  { name: 'desktop', viewport: { width: 1440, height: 900 } },
]) {
  test.describe(name, () => {
    test.use({ ...use, deviceScaleFactor: 2 });

    test('the tour, opened again from Ajustes, lights each part and keeps it readable', async ({ page, context }) => {
      await signInAsNewUser(context, user);
      await page.goto(`${BRIEF_URL}/settings`);
      const install = page.getByRole('dialog', { name: 'Deixe o dápé na tela inicial' });
      if (name !== 'desktop') {
        await install.getByRole('button', { name: 'Entendi' }).click();
        await page.evaluate(() => localStorage.clear());
        await context.clearCookies({ name: 'dape-install-shown' }); // as if the invitation had never been seen
      }
      await page.getByRole('link', { name: 'Ver o tour' }).click();
      for (const [i, title] of TITLES.entries()) {
        const tour = page.getByRole('dialog', { name: title });
        await expect(tour).toContainText(`${i + 1} de 6`);
        await expect(page.getByRole('heading', { name: title })).toBeFocused();
        await page.waitForTimeout(300); // the light slides to the next part
        const [light, card] = await tour.evaluate((d) => [...d.children].map((e) => e.getBoundingClientRect().toJSON() as DOMRect));
        const covered = Math.max(0, Math.min(card!.right, light!.right) - Math.max(card!.left, light!.left)) * Math.max(0, Math.min(card!.bottom, light!.bottom) - Math.max(card!.top, light!.top));
        // A phone on its side has no room for both: there, a small part away from the text may be under the card.
        expect(covered / (light!.width * light!.height), `${title}: the card is off what it explains`).toBeLessThanOrEqual(name === 'landscape' ? 0.25 : 0);
        expect(card!.top >= 0 && card!.left >= 0 && card!.right <= use.viewport.width && card!.bottom <= use.viewport.height, `${title}: the card fits the screen`).toBe(true);
        await page.screenshot({ path: `test-results/tour-${name}-${i + 1}.png` });
        await tour.getByRole('button', { name: i === TITLES.length - 1 ? 'Começar a usar' : 'Próximo' }).click();
      }
      await expect(page).toHaveURL(/\/now$/);
      // The invitation to install does not come right after: it waits for the next screen.
      await expect(page.getByRole('dialog')).toHaveCount(0);
      if (name !== 'desktop') {
        await page.getByRole('link', { name: 'Gastos' }).click();
        await expect(install).toBeVisible();
      }
    });
  });
}

test('leaving before the address is updated does not bring the tour back', async ({ page, context }) => {
  await signInAsNewUser(context, user);
  await page.goto(`${BRIEF_URL}/now?tour=1`);
  await page.route(/\/now(\?|$)/, async (route) => {
    await new Promise((done) => setTimeout(done, 1500));
    await route.continue().catch(() => undefined); // the newer navigation cancels it
  });
  await page.getByRole('button', { name: 'Pular tour' }).click();
  await page.getByRole('link', { name: 'Gastos' }).click();
  await expect(page).toHaveURL(/\/spending$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/now$/);
  await expect(page.getByText('Ainda cabem')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
