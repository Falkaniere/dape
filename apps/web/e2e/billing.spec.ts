import { expect, test } from '@playwright/test';
import type { BrowserContext } from '@playwright/test';
import { db, signInAsNewUser } from './support';

/** The server on 3101 has billing on. The provider is simulated: its answers are intercepted and its webhook is a row update. */
test.use({ baseURL: 'http://localhost:3101' });

const user = (n: number) => `e2e00000-0000-4000-8000-0000000000b${n}`;

async function subscriber(context: BrowserContext, n: number, setup?: (sql: ReturnType<typeof db>, id: string) => Promise<unknown>) {
  const id = user(n);
  await signInAsNewUser(context, id);
  const sql = db();
  // Far ahead of both clocks (the database's real one and the server's fixed one).
  await sql`update app.subscriptions set trial_ends_at = now() + interval '400 days' where user_id = ${id}`;
  await setup?.(sql, id);
  await sql.end();
  return id;
}

test('active trial: chooses a plan and goes to the payment page', async ({ page, context }) => {
  await subscriber(context, 1);
  await page.route('**/api/billing/checkout', (route) => route.fulfill({ json: { url: 'http://localhost:3101/plans?payment=success' } }));
  await page.goto('/plans');
  await expect(page.getByText('R$ 19,90 por mês')).toBeVisible();
  await page.screenshot({ path: 'test-results/billing-plans.png' });
  await page.getByRole('button', { name: 'Assinar o Escada' }).click();
  await expect(page.getByRole('status')).toContainText('Confirmando seu pagamento');
});

test('expired trial: the chat invites to subscribe and the Map keeps working', async ({ page, context }) => {
  await subscriber(context, 2, (sql, id) => sql`update app.subscriptions set trial_ends_at = now() - interval '1 day' where user_id = ${id}`);
  await page.goto('/chat');
  await expect(page.getByText('Seu teste grátis acabou.')).toBeVisible();
  await expect(page.getByRole('textbox')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/billing-chat-expired.png' });
  await page.goto('/map');
  await expect(page.getByRole('main')).toBeVisible();
  await page.goto('/chat');
  await page.getByRole('link', { name: 'Ver planos' }).click();
  await expect(page).toHaveURL(/\/plans$/);
});

test('limit reached: the upload is refused and the manual form opens', async ({ page, context }) => {
  await subscriber(context, 3, async (sql, id) => {
    await sql`update app.subscriptions set status = 'active', current_period_end = now() + interval '400 days' where user_id = ${id}`;
    for (let i = 0; i < 20; i += 1) {
      const document = `e2e00000-0000-4000-9000-${String(i).padStart(12, '0')}`;
      await sql`insert into app.documents (id, user_id, path, mime, bytes, sha256) values (${document}, ${id}, 'e2e/x', 'application/pdf', 1, ${String(i).padStart(64, 'b')})`;
      await sql`insert into app.document_usage (user_id, document_id, month, status) values (${id}, ${document}, date_trunc('month', now())::date, 'consumed')`;
    }
  });
  await page.goto('/chat');
  await page.getByLabel(/Li e aceito/).check();
  await page.getByRole('button', { name: 'Aceitar e continuar' }).click();
  await page.getByRole('button', { name: /foto ou PDF|Anexar/i }).click();
  await page.getByLabel('Escolha uma foto ou um PDF').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]) });
  await expect(page.getByText(/Você já usou os 20 documentos/)).toBeVisible();
  await expect(page.getByLabel('O que foi')).toBeVisible();
  await page.screenshot({ path: 'test-results/billing-limit.png' });
});

test('active subscription: Settings shows the plan and opens the portal', async ({ page, context }) => {
  await subscriber(context, 4, (sql, id) => sql`
    update app.subscriptions set status = 'active', plan = 'plus', current_period_end = now() + interval '400 days',
      stripe_customer_id = 'cus_e2e', stripe_subscription_id = 'sub_e2e' where user_id = ${id}`);
  await page.route('**/api/billing/portal', (route) => route.fulfill({ json: { url: 'http://localhost:3101/plans' } }));
  await page.goto('/settings');
  await expect(page.getByText('Plano Escada')).toBeVisible();
  await page.screenshot({ path: 'test-results/billing-settings.png' });
  await page.getByRole('button', { name: 'Gerenciar assinatura' }).click();
  await expect(page).toHaveURL(/\/plans$/);
});
